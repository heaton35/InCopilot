/*
 * 面试副驾 · 原生系统音频捕获助手 (macOS 14.2+)
 * 基于 Core Audio Process Tap：只读旁路捕获"所有正在输出的进程"的混合音频，
 * 不修改系统默认输出、不创建虚拟音频设备、不占用会议语音通道。
 *
 * 输出协议（stdout，二进制帧）：
 *   首帧:  8 字节头 "SCPTAP01"
 *   元帧:  4 字节小端 [sampleRate:uint32] + 4 字节小端 [channels:uint32]
 *   数据帧: 4 字节小端 [字节数 N] + N 字节 float32 PCM（interleaved，单声道混合）
 *   stderr 输出日志；就绪时 stderr 打印 "READY"；每 2 秒打印 "LEVEL x.xxxx"。
 *
 * 编译: clang -arch x86_64 -framework Foundation -framework CoreAudio \
 *        -framework AudioToolbox -fobjc-arc native-src/audio-helper.m -o native/audio-helper
 *
 * 参考: insidegui/AudioCap (MIT) — AudioHardwareCreateProcessTap + aggregate device 方案
 */
#import <Foundation/Foundation.h>
#import <CoreAudio/CoreAudio.h>
#import <AudioToolbox/AudioToolbox.h>
#import <objc/runtime.h>
#import <objc/message.h>
#import <dlfcn.h>
#include <stdint.h>
#include <string.h>
#include <stdio.h>
#include <signal.h>
#include <unistd.h>

#pragma mark - 动态符号（避开旧 SDK 缺失的新 API 声明）
static void *ca = NULL;
typedef OSStatus (*fnGetPropData)(AudioObjectID, const AudioObjectPropertyAddress *, UInt32, const void *, UInt32 *, void *);
typedef OSStatus (*fnGetPropSize)(AudioObjectID, const AudioObjectPropertyAddress *, UInt32, const void *, UInt32 *);
typedef OSStatus (*fnCreateTap)(id, AudioObjectID *);
typedef OSStatus (*fnDestroyTap)(AudioObjectID);
typedef OSStatus (*fnCreateAgg)(CFDictionaryRef, AudioObjectID *);
typedef OSStatus (*fnDestroyAgg)(AudioObjectID);
typedef OSStatus (*fnCreateIOProcBlock)(AudioDeviceIOProcID *, AudioObjectID, dispatch_queue_t, AudioDeviceIOBlock);
typedef OSStatus (*fnDeviceStart)(AudioDeviceID, AudioDeviceIOProcID);
typedef OSStatus (*fnDeviceStop)(AudioDeviceID, AudioDeviceIOProcID);
typedef OSStatus (*fnDestroyIOProc)(AudioDeviceID, AudioDeviceIOProcID);
static fnGetPropData getPropData; static fnGetPropSize getPropSize;
static fnCreateTap createTap; static fnDestroyTap destroyTap;
static fnCreateAgg createAgg; static fnDestroyAgg destroyAgg;
static fnCreateIOProcBlock createIOProcBlock;
static fnDeviceStart deviceStart; static fnDeviceStop deviceStop; static fnDestroyIOProc destroyIOProc;
static BOOL loadSymbols(void) {
  ca = dlopen("/System/Library/Frameworks/CoreAudio.framework/Versions/A/CoreAudio", RTLD_NOW);
  if (!ca) { fprintf(stderr, "ERR dlopen CoreAudio failed\n"); return NO; }
  getPropData=(fnGetPropData)dlsym(ca,"AudioObjectGetPropertyData");
  getPropSize=(fnGetPropSize)dlsym(ca,"AudioObjectGetPropertyDataSize");
  createTap=(fnCreateTap)dlsym(ca,"AudioHardwareCreateProcessTap");
  destroyTap=(fnDestroyTap)dlsym(ca,"AudioHardwareDestroyProcessTap");
  createAgg=(fnCreateAgg)dlsym(ca,"AudioHardwareCreateAggregateDevice");
  destroyAgg=(fnDestroyAgg)dlsym(ca,"AudioHardwareDestroyAggregateDevice");
  createIOProcBlock=(fnCreateIOProcBlock)dlsym(ca,"AudioDeviceCreateIOProcIDWithBlock");
  deviceStart=(fnDeviceStart)dlsym(ca,"AudioDeviceStart");
  deviceStop=(fnDeviceStop)dlsym(ca,"AudioDeviceStop");
  destroyIOProc=(fnDestroyIOProc)dlsym(ca,"AudioDeviceDestroyIOProcID");
  if(!getPropData||!getPropSize||!createTap||!createAgg||!createIOProcBlock||!deviceStart){fprintf(stderr,"ERR missing symbols\n");return NO;}
  return YES;
}

#pragma mark - 常量（旧 SDK 缺定义，手写公开值）
#define SEL_PROC_LIST ((AudioObjectPropertySelector)'proc')
#define SEL_DEF_SYS_OUT ((AudioObjectPropertySelector)'dOut')
#define SEL_DEVICE_UID ((AudioObjectPropertySelector)'uid ')
#define SEL_TAP_FORMAT ((AudioObjectPropertySelector)'fmts')
#define SCOPE_GLOBAL kAudioObjectPropertyScopeGlobal
#define ELEM_MAIN ((AudioObjectPropertyElement)0)
#define SYS_OBJECT kAudioObjectSystemObject
static NSString *const kAggName=@"name", *const kAggUID=@"uid", *const kAggMain=@"main";
static NSString *const kAggPrivate=@"private", *const kAggStacked=@"stacked", *const kAggTapAuto=@"tapautostart";
static NSString *const kAggSubList=@"subdevices", *const kAggTapList=@"taps";
static NSString *const kSubUID=@"uid", *const kTapUID=@"uid", *const kTapDrift=@"driftcompensation";

#pragma mark - 状态
static AudioObjectID gTapID=kAudioObjectUnknown, gAggID=kAudioObjectUnknown;
static AudioDeviceIOProcID gIOProcID=NULL;
static AudioStreamBasicDescription gASBD;
static dispatch_queue_t gIOQueue;
static NSLock *gOutLock;
static volatile int gHeaderSent=0;
static Float32 gPeak=0; static int gFrames=0;
static void writeAll(const void*buf,size_t len){const uint8_t*p=(const uint8_t*)buf;while(len>0){ssize_t n=write(STDOUT_FILENO,p,len);if(n<=0)break;p+=n;len-=(size_t)n;}}
static BOOL readUI32(AudioObjectID obj,AudioObjectPropertySelector sel,UInt32*out){AudioObjectPropertyAddress a={sel,SCOPE_GLOBAL,ELEM_MAIN};UInt32 s=sizeof(UInt32);return getPropData(obj,&a,0,NULL,&s,out)==noErr;}
static NSString* readCFStringProp(AudioObjectID obj,AudioObjectPropertySelector sel){AudioObjectPropertyAddress a={sel,SCOPE_GLOBAL,ELEM_MAIN};UInt32 s=0;if(getPropSize(obj,&a,0,NULL,&s)!=noErr||s==0)return nil;CFStringRef str=NULL;UInt32 sz=sizeof(CFStringRef);if(getPropData(obj,&a,0,NULL,&sz,&str)!=noErr||!str)return nil;NSString*r=[(__bridge NSString*)str copy];CFRelease(str);return r;}

#pragma mark - TAP 构造
static Class gTapDescClass;
static id makeTapDescription(NSArray<NSNumber*>*procIDs,NSString*uuid){
  SEL sel=NSSelectorFromString(@"initStereoMixdownOfProcessesIDs:");
  if(![gTapDescClass instancesRespondToSelector:sel]) sel=NSSelectorFromString(@"initStereoMixdownOfProcesses:");
  id desc=[[gTapDescClass alloc] performSelector:sel withObject:procIDs];
  if(!desc)return nil;
  SEL su=NSSelectorFromString(@"setUUID:");
  if([desc respondsToSelector:su]){NSUUID*u=[[NSUUID alloc]initWithUUIDString:uuid];((void(*)(id,SEL,id))objc_msgSend)(desc,su,u);}
  SEL sm=NSSelectorFromString(@"setMuteBehavior:"); // 0=unmuted：不改系统输出（红线）
  if([desc respondsToSelector:sm]) ((void(*)(id,SEL,NSInteger))objc_msgSend)(desc,sm,(NSInteger)0);
  SEL sp=NSSelectorFromString(@"setPrivate:");
  if([desc respondsToSelector:sp]) ((void(*)(id,SEL,BOOL))objc_msgSend)(desc,sp,YES);
  return desc;
}
static BOOL setup(void){
  gTapDescClass=NSClassFromString(@"CATapDescription");
  if(!gTapDescClass){fprintf(stderr,"ERR CATapDescription unavailable (need macOS 14.2+)\n");return NO;}
  AudioObjectPropertyAddress pa={SEL_PROC_LIST,SCOPE_GLOBAL,ELEM_MAIN};
  UInt32 bytes=0;OSStatus st=getPropSize(SYS_OBJECT,&pa,0,NULL,&bytes);
  if(st!=noErr||bytes==0){fprintf(stderr,"ERR proc list unavailable status=%d bytes=%u (需要屏幕录制权限)\n",st,bytes);return NO;}
  AudioObjectID*ids=(AudioObjectID*)malloc(bytes);UInt32 sz=bytes;
  st=getPropData(SYS_OBJECT,&pa,0,NULL,&sz,ids);
  if(st!=noErr){fprintf(stderr,"ERR proc list read status=%d\n",st);free(ids);return NO;}
  NSMutableArray<NSNumber*>*procIDs=[NSMutableArray array];
  for(UInt32 i=0;i<sz/sizeof(AudioObjectID);i++){
    UInt32 running=0,output=0;
    if(readUI32(ids[i],(AudioObjectPropertySelector)'run ',&running)&&running){
      readUI32(ids[i],(AudioObjectPropertySelector)'orau',&output);
      if(output)[procIDs addObject:@(ids[i])];
    }
  }
  free(ids);
  if(procIDs.count==0){fprintf(stderr,"WARN no output process filtered; using all\n");sz=bytes;ids=(AudioObjectID*)malloc(bytes);if(getPropData(SYS_OBJECT,&pa,0,NULL,&sz,ids)==noErr)for(UInt32 i=0;i<sz/sizeof(AudioObjectID);i++)[procIDs addObject:@(ids[i])];free(ids);}
  fprintf(stderr,"INFO output processes: %lu\n",(unsigned long)procIDs.count);
  NSString*tapUUID=[NSUUID UUID].UUIDString;
  id desc=makeTapDescription(procIDs,tapUUID);
  if(!desc){fprintf(stderr,"ERR create CATapDescription failed\n");return NO;}
  st=createTap(desc,&gTapID);
  if(st!=noErr){fprintf(stderr,"ERR CreateProcessTap status=%d\n",st);return NO;}
  fprintf(stderr,"INFO tap created id=%u\n",gTapID);
  AudioObjectID defOut=kAudioObjectUnknown;
  if(!readUI32(SYS_OBJECT,SEL_DEF_SYS_OUT,&defOut)){fprintf(stderr,"ERR read default output\n");return NO;}
  NSString*outUID=readCFStringProp(defOut,SEL_DEVICE_UID);
  if(!outUID){fprintf(stderr,"ERR read output UID\n");return NO;}
  NSString*aggUID=[NSUUID UUID].UUIDString;
  NSDictionary*agg=@{kAggName:[@"SCPTap-" stringByAppendingString:aggUID],kAggUID:aggUID,kAggMain:outUID,
    kAggPrivate:@YES,kAggStacked:@NO,kAggTapAuto:@YES,kAggSubList:@[@{kSubUID:outUID}],
    kAggTapList:@[@{kTapUID:tapUUID,kTapDrift:@YES}]};
  st=createAgg((__bridge CFDictionaryRef)agg,&gAggID);
  if(st!=noErr){fprintf(stderr,"ERR create aggregate status=%d\n",st);return NO;}
  fprintf(stderr,"INFO aggregate device id=%u\n",gAggID);
  AudioObjectPropertyAddress fa={SEL_TAP_FORMAT,SCOPE_GLOBAL,ELEM_MAIN};UInt32 fsz=sizeof(gASBD);
  st=getPropData(gTapID,&fa,0,NULL,&fsz,&gASBD);
  if(st!=noErr){memset(&gASBD,0,sizeof(gASBD));gASBD.mSampleRate=48000;gASBD.mChannelsPerFrame=2;gASBD.mFormatID=kAudioFormatLinearPCM;gASBD.mBitsPerChannel=32;gASBD.mFormatFlags=kAudioFormatFlagIsFloat;}
  fprintf(stderr,"INFO format rate=%.0f ch=%u\n",gASBD.mSampleRate,(unsigned)gASBD.mChannelsPerFrame);
  return YES;
}

#pragma mark - IO 回调
static void ioBlock(const AudioTimeStamp*now,const AudioBufferList*in,const AudioTimeStamp*it,AudioBufferList*out,const AudioTimeStamp*ot){
  if(!in||in->mNumberBuffers==0)return;
  UInt32 ch=gASBD.mChannelsPerFrame?gASBD.mChannelsPerFrame:2;
  UInt32 frames=in->mBuffers[0].mDataByteSize/sizeof(Float32)/ch;
  if(frames==0)return;
  const Float32*src=(const Float32*)in->mBuffers[0].mData;
  Float32 peak=0;for(UInt32 i=0;i<frames*ch&&i<4096;i++){Float32 v=src[i]<0?-src[i]:src[i];if(v>peak)peak=v;}
  gPeak=peak;gFrames+=frames;
  static UInt32 acc=0;static Float32 buf[48000];
  UInt32 need=(UInt32)(gASBD.mSampleRate*0.1);
  for(UInt32 f=0;f<frames;f++){Float32 m=0;for(UInt32 c=0;c<ch;c++)m+=src[f*ch+c];m/=ch;if(acc<48000)buf[acc++]=m;}
  if(acc>=need){
    [gOutLock lock];
    if(!gHeaderSent){writeAll("SCPTAP01",8);UInt32 hdr[2]={(UInt32)gASBD.mSampleRate,1};writeAll(hdr,8);gHeaderSent=1;}
    UInt32 n=need*(UInt32)sizeof(Float32);writeAll(&n,4);writeAll(buf,n);[gOutLock unlock];
    memmove(buf,buf+need,(acc-need)*sizeof(Float32));acc-=need;
  }
}
static void teardown(int sig){
  if(gAggID&&gIOProcID){deviceStop(gAggID,gIOProcID);destroyIOProc(gAggID,gIOProcID);}
  if(gAggID)destroyAgg(gAggID);if(gTapID)destroyTap(gTapID);
  fprintf(stderr,"INFO stopped frames=%d\n",gFrames);exit(0);
}
int main(int argc,const char*argv[]){
  @autoreleasepool{
    signal(SIGTERM,teardown);signal(SIGINT,teardown);
    gOutLock=[NSLock new];
    if(!loadSymbols())return 2;
    if(!setup())return 3;
    gIOQueue=dispatch_queue_create("com.simpleway.scpaudio",DISPATCH_QUEUE_SERIAL);
    OSStatus st=createIOProcBlock(&gIOProcID,gAggID,gIOQueue,^(const AudioTimeStamp*n,const AudioBufferList*i,const AudioTimeStamp*it,AudioBufferList*o,const AudioTimeStamp*ot){ioBlock(n,i,it,o,ot);});
    if(st!=noErr){fprintf(stderr,"ERR create IOProc status=%d\n",st);return 4;}
    st=deviceStart(gAggID,gIOProcID);
    if(st!=noErr){fprintf(stderr,"ERR device start status=%d\n",st);return 5;}
    fprintf(stderr,"READY\n");
    while(1){[[NSRunLoop currentRunLoop]runUntilDate:[NSDate dateWithTimeIntervalSinceNow:2.0]];fprintf(stderr,"LEVEL %.4f frames=%d\n",gPeak,gFrames);}
  }
  return 0;
}
