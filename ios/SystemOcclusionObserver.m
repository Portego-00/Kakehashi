//
//  SystemOcclusionObserver.m
//  wanikani
//
//  Event-driven observer for iOS 27.1+ UIView reserved occlusion regions
//  (Dynamic Island, active Live Activities, camera cutouts, and vertical status
//  bars on foldable displays such as iPhone Duo). Compiles cleanly on older
//  iOS SDKs and gracefully reports empty regions below iOS 27.1.
//

#import <Foundation/Foundation.h>
#import <UIKit/UIKit.h>
#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>

static NSString *const kSystemOcclusionDidChangeEvent = @"SystemOcclusionDidChange";

@interface KKSystemOcclusionProbeView : UIView
@property (nonatomic, copy) dispatch_block_t onLayoutCallback;
@end

@implementation KKSystemOcclusionProbeView

- (instancetype)initWithFrame:(CGRect)frame {
  self = [super initWithFrame:frame];
  if (self) {
    self.userInteractionEnabled = NO;
    self.backgroundColor = UIColor.clearColor;
    self.opaque = NO;
    self.accessibilityElementsHidden = YES;
    self.isAccessibilityElement = NO;
    self.autoresizingMask = UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleHeight;
#if defined(__IPHONE_27_1) && __IPHONE_OS_VERSION_MAX_ALLOWED >= __IPHONE_27_1
    if (@available(iOS 27.1, *)) {
      if ([UITraitCollection respondsToSelector:@selector(systemTraitsAffectingVerticalBarEdge)]) {
        NSArray<UITrait> *traits = UITraitCollection.systemTraitsAffectingVerticalBarEdge;
        if (traits.count > 0) {
          __weak typeof(self) weakSelf = self;
          [self registerForTraitChanges:traits
                            withHandler:^(__unused id<UITraitEnvironment> traitEnvironment,
                                          __unused UITraitCollection *previousCollection) {
                              if (weakSelf.onLayoutCallback) {
                                weakSelf.onLayoutCallback();
                              }
                            }];
        }
      }
    }
#endif
  }
  return self;
}

- (void)layoutSubviews {
  [super layoutSubviews];
#if defined(__IPHONE_27_1) && __IPHONE_OS_VERSION_MAX_ALLOWED >= __IPHONE_27_1
  if (@available(iOS 27.1, *)) {
    // Query reserved occlusion regions synchronously inside layoutSubviews so
    // UIKit automatically invalidates layout on foreground Live Activity updates.
    (void)[self reservedRegionsOfKind:[UIViewReservedRegionKind occlusionRegionKind]];
  }
#endif
  if (self.onLayoutCallback) {
    self.onLayoutCallback();
  }
}

- (void)safeAreaInsetsDidChange {
  [super safeAreaInsetsDidChange];
  if (self.onLayoutCallback) {
    self.onLayoutCallback();
  }
}

- (void)didMoveToWindow {
  [super didMoveToWindow];
  if (self.onLayoutCallback) {
    self.onLayoutCallback();
  }
}

@end

@interface SystemOcclusionObserver : RCTEventEmitter <RCTBridgeModule>
@property (nonatomic, assign) BOOL hasListeners;
@property (nonatomic, weak) UIWindow *observedWindow;
@property (nonatomic, weak) UIView *observedHostView;
@property (nonatomic, strong) KKSystemOcclusionProbeView *probeView;
@property (nonatomic, strong) NSDictionary *lastEmittedSnapshot;
@property (nonatomic, copy, nullable) dispatch_block_t pendingCoalescedEmit;
@property (nonatomic, copy, nullable) dispatch_block_t pendingPostActivationEmit;
@end

@implementation SystemOcclusionObserver

RCT_EXPORT_MODULE();

+ (BOOL)requiresMainQueueSetup {
  return YES;
}

- (dispatch_queue_t)methodQueue {
  return dispatch_get_main_queue();
}

- (NSArray<NSString *> *)supportedEvents {
  return @[kSystemOcclusionDidChangeEvent];
}

- (void)startObserving {
  self.hasListeners = YES;
  dispatch_async(dispatch_get_main_queue(), ^{
    if (!self.hasListeners) {
      return;
    }
    [self installObserversIfNeeded];
    [self attachProbeToActiveWindow];
    [self emitSnapshotIfChanged:YES];
  });
}

- (void)stopObserving {
  self.hasListeners = NO;
  dispatch_async(dispatch_get_main_queue(), ^{
    if (self.hasListeners) {
      return;
    }
    [self teardownObservers];
  });
}

- (void)invalidate {
  [super invalidate];
  self.hasListeners = NO;
  dispatch_async(dispatch_get_main_queue(), ^{
    [self teardownObservers];
  });
}

- (void)dealloc {
  if (_pendingCoalescedEmit) {
    dispatch_block_cancel(_pendingCoalescedEmit);
    _pendingCoalescedEmit = nil;
  }
  if (_pendingPostActivationEmit) {
    dispatch_block_cancel(_pendingPostActivationEmit);
    _pendingPostActivationEmit = nil;
  }
  [[NSNotificationCenter defaultCenter] removeObserver:self];
}

RCT_EXPORT_METHOD(getCurrentSnapshot:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  dispatch_async(dispatch_get_main_queue(), ^{
    if (self.hasListeners) {
      [self attachProbeToActiveWindow];
    }
    resolve([self buildSnapshot]);
  });
}

#pragma mark - Observers

- (void)installObserversIfNeeded {
  NSNotificationCenter *nc = [NSNotificationCenter defaultCenter];
  [nc removeObserver:self];
  [nc addObserver:self
         selector:@selector(handleWindowOrSceneChange:)
             name:UIWindowDidBecomeKeyNotification
           object:nil];
  [nc addObserver:self
         selector:@selector(handleWindowOrSceneChange:)
             name:UIWindowDidBecomeVisibleNotification
           object:nil];
  [nc addObserver:self
         selector:@selector(handleWindowOrSceneChange:)
             name:UIApplicationDidBecomeActiveNotification
           object:nil];
  [nc addObserver:self
         selector:@selector(handleWindowOrSceneChange:)
             name:UISceneDidActivateNotification
           object:nil];
}

- (void)teardownObservers {
  if (self.pendingCoalescedEmit) {
    dispatch_block_cancel(self.pendingCoalescedEmit);
    self.pendingCoalescedEmit = nil;
  }
  if (self.pendingPostActivationEmit) {
    dispatch_block_cancel(self.pendingPostActivationEmit);
    self.pendingPostActivationEmit = nil;
  }
  [[NSNotificationCenter defaultCenter] removeObserver:self];
  [self.probeView removeFromSuperview];
  self.probeView = nil;
  self.observedHostView = nil;
  self.observedWindow = nil;
  self.lastEmittedSnapshot = nil;
}

- (void)scheduleCoalescedEmit {
  if (!self.hasListeners) {
    return;
  }
  if (self.pendingCoalescedEmit) {
    dispatch_block_cancel(self.pendingCoalescedEmit);
    self.pendingCoalescedEmit = nil;
  }
  __weak typeof(self) weakSelf = self;
  dispatch_block_t block = dispatch_block_create(0, ^{
    if (!weakSelf || !weakSelf.hasListeners) {
      return;
    }
    weakSelf.pendingCoalescedEmit = nil;
    [weakSelf emitSnapshotIfChanged:NO];
  });
  self.pendingCoalescedEmit = block;
  // Coalesce bursty layoutSubviews / safeAreaInsetsDidChange / trait callbacks
  // emitted across intermediate frames of fold, unfold, and rotation animations.
  dispatch_after(
    dispatch_time(DISPATCH_TIME_NOW, (int64_t)(0.025 * NSEC_PER_SEC)),
    dispatch_get_main_queue(),
    block
  );
}

- (void)handleWindowOrSceneChange:(NSNotification *)notification {
  __weak typeof(self) weakSelf = self;
  dispatch_async(dispatch_get_main_queue(), ^{
    if (!weakSelf || !weakSelf.hasListeners) {
      return;
    }
    [weakSelf attachProbeToActiveWindow];
    [weakSelf scheduleCoalescedEmit];
    // iOS 27.1+ Dynamic Island / Live Activity entrance animates occlusion height
    // over ~350ms after scene activation; coalesce and re-sample once after settle.
    if (weakSelf.pendingPostActivationEmit) {
      dispatch_block_cancel(weakSelf.pendingPostActivationEmit);
      weakSelf.pendingPostActivationEmit = nil;
    }
    dispatch_block_t postBlock = dispatch_block_create(0, ^{
      if (!weakSelf || !weakSelf.hasListeners) {
        return;
      }
      weakSelf.pendingPostActivationEmit = nil;
      [weakSelf attachProbeToActiveWindow];
      [weakSelf emitSnapshotIfChanged:NO];
    });
    weakSelf.pendingPostActivationEmit = postBlock;
    dispatch_after(
      dispatch_time(DISPATCH_TIME_NOW, (int64_t)(0.55 * NSEC_PER_SEC)),
      dispatch_get_main_queue(),
      postBlock
    );
  });
}

- (nullable UIWindow *)activeForegroundKeyWindow {
  UIWindow *fallbackKey = nil;
  UIWindow *fallbackActive = nil;
  for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
    if (![scene isKindOfClass:[UIWindowScene class]]) {
      continue;
    }
    UIWindowScene *windowScene = (UIWindowScene *)scene;
    BOOL isForegroundActive = windowScene.activationState == UISceneActivationStateForegroundActive;
    for (UIWindow *window in windowScene.windows) {
      if (window.hidden || window.windowLevel != UIWindowLevelNormal) {
        continue;
      }
      if (isForegroundActive && window.isKeyWindow) {
        return window;
      }
      if (isForegroundActive && !fallbackActive) {
        fallbackActive = window;
      }
      if (window.isKeyWindow && !fallbackKey) {
        fallbackKey = window;
      }
    }
  }
  return fallbackActive ?: fallbackKey;
}

- (void)attachProbeToActiveWindow {
  UIWindow *window = [self activeForegroundKeyWindow];
  if (!window) {
    return;
  }
  UIView *hostView = window.rootViewController.view ?: window;
  if (self.observedWindow == window && self.observedHostView == hostView && self.probeView.superview == hostView) {
    return;
  }
  [self.probeView removeFromSuperview];
  KKSystemOcclusionProbeView *probe = [[KKSystemOcclusionProbeView alloc] initWithFrame:hostView.bounds];
  __weak typeof(self) weakSelf = self;
  probe.onLayoutCallback = ^{
    [weakSelf scheduleCoalescedEmit];
  };
  [hostView insertSubview:probe atIndex:0];
  self.probeView = probe;
  self.observedHostView = hostView;
  self.observedWindow = window;
}

#pragma mark - Snapshot

static double kk_roundTenth(CGFloat value) {
  if (!isfinite(value)) {
    return 0.0;
  }
  return round(value * 10.0) / 10.0;
}

- (NSDictionary *)buildSnapshot {
  UIWindow *window = [self activeForegroundKeyWindow];
  if (!window) {
    return @{
      @"boundsWidth": @(0),
      @"boundsHeight": @(0),
      @"verticalBarEdge": @"unspecified",
      @"regions": @[],
      @"supported": @(NO),
    };
  }

  CGRect bounds = window.bounds;
  NSString *verticalBarEdge = @"unspecified";
  NSMutableArray<NSDictionary *> *regions = [NSMutableArray array];
  BOOL supported = NO;

#if defined(__IPHONE_27_1) && __IPHONE_OS_VERSION_MAX_ALLOWED >= __IPHONE_27_1
  if (@available(iOS 27.1, *)) {
    supported = YES;
    UIView *queryView = (self.probeView && self.probeView.window == window) ? self.probeView : window;
    UIVerticalBarEdge edge = queryView.traitCollection.verticalBarEdge;
    if (edge == UIVerticalBarEdgeUnspecified) {
      edge = window.traitCollection.verticalBarEdge;
    }
    if (edge == UIVerticalBarEdgeLeading) {
      verticalBarEdge = @"leading";
    } else if (edge == UIVerticalBarEdgeTrailing) {
      verticalBarEdge = @"trailing";
    }

    UIView *sourceView = queryView;
    NSArray<UIViewReservedRegion *> *reserved =
      [sourceView reservedRegionsOfKind:[UIViewReservedRegionKind occlusionRegionKind]];
    if (reserved.count == 0 && sourceView != window) {
      sourceView = window;
      reserved = [window reservedRegionsOfKind:[UIViewReservedRegionKind occlusionRegionKind]];
    }
    for (UIViewReservedRegion *region in reserved) {
      if (!region.isActive) {
        continue;
      }
      CGRect frame = (sourceView == window)
        ? region.frame
        : [sourceView convertRect:region.frame toView:window];
      if (CGRectIsEmpty(frame) ||
          !isfinite(frame.origin.x) ||
          !isfinite(frame.origin.y) ||
          !isfinite(frame.size.width) ||
          !isfinite(frame.size.height)) {
        continue;
      }
      [regions addObject:@{
        @"x": @(kk_roundTenth(frame.origin.x)),
        @"y": @(kk_roundTenth(frame.origin.y)),
        @"width": @(kk_roundTenth(frame.size.width)),
        @"height": @(kk_roundTenth(frame.size.height)),
      }];
    }
  }
#endif

  return @{
    @"boundsWidth": @(kk_roundTenth(bounds.size.width)),
    @"boundsHeight": @(kk_roundTenth(bounds.size.height)),
    @"verticalBarEdge": verticalBarEdge,
    @"regions": regions,
    @"supported": @(supported),
  };
}

- (void)emitSnapshotIfChanged:(BOOL)force {
  if (!self.hasListeners) {
    return;
  }
  NSDictionary *snapshot = [self buildSnapshot];
  if (!force && self.lastEmittedSnapshot && [self.lastEmittedSnapshot isEqualToDictionary:snapshot]) {
    return;
  }
  self.lastEmittedSnapshot = snapshot;
  [self sendEventWithName:kSystemOcclusionDidChangeEvent body:snapshot];
}

@end
