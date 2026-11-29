import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, type StyleProp, type ViewStyle } from 'react-native';

const MotionAllowed = createContext(false);
export const nativeDriver = Platform.OS !== 'web';
export const easeOut = Easing.bezier(0.22, 1, 0.36, 1);

export function DashboardMotionProvider({ children }: { children: ReactNode }) {
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    let acceptInitial = true;
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', reduced => {
      acceptInitial = false;
      setAllowed(!reduced);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (acceptInitial) setAllowed(!reduced);
    }).catch(() => {});
    return () => { acceptInitial = false; sub?.remove(); };
  }, []);
  return <MotionAllowed.Provider value={allowed}>{children}</MotionAllowed.Provider>;
}
export function useMotionAllowed() { return useContext(MotionAllowed); }

// Keep the content visible while the operating system's preference is loading.
export function useRevealProgress(changeKey: string, duration: number, delay = 0) {
  const allowed = useContext(MotionAllowed);
  const progress = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!allowed) { progress.setValue(1); return; }
    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1, duration, delay, easing: easeOut,
      useNativeDriver: nativeDriver, isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [allowed, changeKey, duration, delay, progress]);
  return progress;
}

export function DashboardReveal({ changeKey, children, style }: { changeKey: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const progress = useRevealProgress(changeKey, 260);
  return <Animated.View style={[style, { opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }]}>{children}</Animated.View>;
}

// 카드가 순서대로 살짝 떠오르며 나타난다. index마다 조금씩 늦게 시작한다.
export function Rise({ changeKey, index = 0, children, style, distance = 14 }: { changeKey: string; index?: number; children: ReactNode; style?: StyleProp<ViewStyle>; distance?: number }) {
  const progress = useRevealProgress(changeKey, 520, Math.min(index, 8) * 70);
  return <Animated.View style={[style, {
    opacity: progress,
    transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }],
  }]}>{children}</Animated.View>;
}

// 숫자가 0에서 목표값까지 부드럽게 올라간다. 모션 감소 설정이면 바로 목표값을 보인다.
export function useCountUp(target: number, changeKey: string, duration = 900, delay = 0) {
  const allowed = useContext(MotionAllowed);
  const [value, setValue] = useState(target);
  useEffect(() => {
    if (!allowed || target === 0) { setValue(target); return; }
    let frame = 0, start: number | null = null, timer: ReturnType<typeof setTimeout> | undefined;
    const tick = (stamp: number) => {
      if (start === null) start = stamp;
      const t = Math.min(1, (stamp - start) / duration), eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(target * eased));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    setValue(0);
    timer = setTimeout(() => { frame = requestAnimationFrame(tick); }, delay);
    return () => { cancelAnimationFrame(frame); if (timer) clearTimeout(timer); };
  }, [allowed, target, changeKey, duration, delay]);
  return value;
}

// 누르면 살짝 작아지고 놓으면 돌아오는 눌림 효과.
export function usePressScale(to = 0.98) {
  const scale = useRef(new Animated.Value(1)).current;
  const animate = (v: number) => Animated.spring(scale, { toValue: v, useNativeDriver: nativeDriver, speed: 40, bounciness: 0 }).start();
  return { scale, onPressIn: () => animate(to), onPressOut: () => animate(1) };
}
