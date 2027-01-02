import { SymbolView } from 'expo-symbols';
import { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnUI } from 'react-native-worklets';
import Svg, { Path } from 'react-native-svg';

import { useColorScheme } from '@/lib/theme-preference';
import { useExperimentalUi } from '@/lib/ui-style-preference';
import { figureSlotCount, frameAt, stageClip, trailedPart, type Clip3D, type FigureFrame, type Part, type SceneryFace } from '@/lib/rig3d';

/** The time at which a clip arrives at its nth keyframe. Its whole length, for the last one. */
function keyframeTime(clip: Clip3D, index: number): number {
  let total = 0;
  for (let i = 1; i <= index; i++) total += clip.keyframes[i].ms;
  return total;
}

/**
 * Loops a clip's time for as long as it's on screen, or holds its key pose if reduced motion is on
 * or `still` is requested. While not `playing` it waits on its first frame, and starts from the
 * beginning once it is. While `paused` it freezes where it is, and carries on from that frame once it isn't.
 */
function useClipTime(clip: Clip3D, playing: boolean, paused: boolean, still: boolean) {
  const reducedMotion = useReducedMotion();
  const frozen = reducedMotion || still;
  const time = useSharedValue(keyframeTime(clip, clip.stillFrame));

  useEffect(() => {
    time.set(frozen ? keyframeTime(clip, clip.stillFrame) : 0);
  }, [clip, playing, frozen, time]);

  useEffect(() => {
    if (frozen || !playing || paused) return;
    const duration = keyframeTime(clip, clip.keyframes.length - 1);
    const easing = Easing.linear;
    // Runs on the UI thread, after the reset above, so it reads the frame a pause stopped on.
    scheduleOnUI(() => {
      const from = time.get() % duration;
      const loop = withRepeat(withSequence(withTiming(0, { duration: 0 }), withTiming(duration, { duration, easing })), -1, false);
      time.set(from === 0 ? loop : withSequence(withTiming(duration, { duration: duration - from, easing }), loop));
    });
    return () => cancelAnimation(time);
  }, [clip, playing, paused, frozen, time]);

  return time;
}

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Classic mint-teal palette and experimental Warm Studio (light) / Nocturnal Calm (dark) palettes. */
const PALETTES = {
  classic: {
    background: '#E3EEEC',
    mat: '#D0E6E2',
    near: '#0B776C',
    far: '#7DC4BA',
    shadow: '#0B3B36',
    accent: '#F08A4B',
    strap: '#D9443B',
    /** The sides of a piece of scenery: its top, then the side turned more toward the camera, then the other. */
    scenery: { light: '#C9DDD9', mid: '#B4CFCA', dark: '#A3C2BC' },
    blueBlock: { light: '#5E9CE0', mid: '#3F7EC4', dark: '#2D62A0' },
    /** The screen is lit like an old LCD, with the reading in dark segments on it. */
    phone: { body: '#22302E', screen: '#8FB5AE', reading: '#13211F', band: '#3E4D4B' },
    tape: { strip: '#E9C46A', marks: '#5B4A1E' },
    dumbbell: { handle: '#3E4D4B', weight: '#22302E' },
    badge: { background: '#FFFFFF', text: '#0B3B36' },
  },
  light: {
    background: '#EAE4D8',
    mat: '#DDD5C6',
    near: '#1E4D45',
    far: '#7A9E96',
    shadow: '#191917',
    accent: '#C4653F',
    strap: '#B33A2E',
    scenery: { light: '#D8D0C0', mid: '#C8BFAE', dark: '#B7AD9A' },
    blueBlock: { light: '#6298D4', mid: '#457BB8', dark: '#316096' },
    phone: { body: '#262522', screen: '#9AA89F', reading: '#191917', band: '#494640' },
    tape: { strip: '#D9B662', marks: '#5B4A1E' },
    dumbbell: { handle: '#494640', weight: '#262522' },
    badge: { background: '#F4F1EA', text: '#191917' },
  },
  dark: {
    background: '#1D1B18',
    mat: '#272420',
    near: '#73A396',
    far: '#456159',
    shadow: '#0A0908',
    accent: '#D99B43',
    strap: '#E06C61',
    scenery: { light: '#35312B', mid: '#2C2823', dark: '#23201C' },
    blueBlock: { light: '#6BA7E5', mid: '#4B85C4', dark: '#34649A' },
    phone: { body: '#3B3731', screen: '#7D8E86', reading: '#141311', band: '#57524A' },
    tape: { strip: '#C9A452', marks: '#3D3114' },
    dumbbell: { handle: '#57524A', weight: '#3B3731' },
    badge: { background: '#2A2723', text: '#EDEAE2' },
  },
} as const;

type FigurePalette = (typeof PALETTES)[keyof typeof PALETTES];

/** How far the background shows around each part of the body, so limbs that cross stay apart. */
const OUTLINE = 4.5;
/** How far the background shows around a dumbbell. */
const DUMBBELL_OUTLINE = 3;
/** How thick the lines between a hand's fingers are. */
const FINGER_LINE = 1.8;
/** How thick the lines across the mat are under a figure the camera follows. */
const FLOOR_LINE = 4;

/**
 * The clip's phone, if it's on this slot's part right now: under the limb when it's on the far
 * side of it, or over it. The strap that holds it on goes over the limb and behind the phone, like
 * an armband, so it doesn't hide the reading.
 */
function PhoneLayer({ frame, index, over, colors }: { frame: SharedValue<FigureFrame>; index: number; over: boolean; colors: FigurePalette }) {
  const shown = (f: FigureFrame) => {
    'worklet';
    return !f.slots[index].hand && f.phone.part === f.slots[index].part && f.phone.over === over;
  };
  const body = useAnimatedProps(() => {
    const f = frame.get();
    return { d: shown(f) ? f.phone.body : '' };
  });
  const screen = useAnimatedProps(() => {
    const f = frame.get();
    return { d: shown(f) ? f.phone.screen : '' };
  });
  const reading = useAnimatedProps(() => {
    const f = frame.get();
    return { d: shown(f) ? f.phone.reading : '' };
  });
  const band = useAnimatedProps(() => {
    const f = frame.get();
    return { d: over && !f.slots[index].hand && f.phone.part === f.slots[index].part ? f.phone.band : '' };
  });
  return (
    <>
      {over && <AnimatedPath animatedProps={band} fill="none" stroke={colors.phone.band} strokeWidth={5} strokeLinecap="round" />}
      <AnimatedPath animatedProps={body} fill={colors.phone.body} stroke={colors.background} strokeWidth={2} strokeLinejoin="round" />
      <AnimatedPath animatedProps={screen} fill={colors.phone.screen} />
      <AnimatedPath animatedProps={reading} fill="none" stroke={colors.phone.reading} strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" />
    </>
  );
}

/**
 * The half of a dumbbell on one side of the hand holding it, if this slot is that hand's arm: the
 * far half under the arm (`under`), the near one over it (`over`). Outlined in the background color,
 * like the body. Where the far half is in front of the upper arm, it goes over the arm instead
 * (`raised`), with the forearm and hand drawn again over it in the arm's colors.
 */
function DumbbellLayer({
  frame,
  index,
  stage,
  colors,
}: {
  frame: SharedValue<FigureFrame>;
  index: number;
  stage: 'under' | 'raised' | 'over';
  colors: FigurePalette;
}) {
  const dumbbellOf = (f: FigureFrame) => {
    'worklet';
    const slot = f.slots[index];
    if (slot.hand || (slot.part !== 'rightArm' && slot.part !== 'leftArm')) return null;
    return f.dumbbells[slot.part];
  };
  const half = (f: FigureFrame) => {
    'worklet';
    const dumbbell = dumbbellOf(f);
    if (!dumbbell) return null;
    if (stage === 'over') return dumbbell.over;
    return (stage === 'raised') === dumbbell.raised ? dumbbell.under : null;
  };
  const handle = useAnimatedProps(() => ({ d: half(frame.get())?.handle ?? '' }));
  const weight = useAnimatedProps(() => ({ d: half(frame.get())?.weight ?? '' }));
  const cover = (f: FigureFrame) => {
    'worklet';
    return stage === 'raised' ? (dumbbellOf(f)?.cover ?? '') : '';
  };
  const far = useAnimatedProps(() => {
    const f = frame.get();
    return { d: f.slots[index].accent ? '' : cover(f) };
  });
  const near = useAnimatedProps(() => {
    const f = frame.get();
    return { d: f.slots[index].accent ? '' : cover(f), fillOpacity: f.slots[index].shade };
  });
  const accent = useAnimatedProps(() => {
    const f = frame.get();
    return { d: f.slots[index].accent ? cover(f) : '' };
  });
  return (
    <>
      <AnimatedPath animatedProps={handle} fill={colors.dumbbell.handle} stroke={colors.background} strokeWidth={DUMBBELL_OUTLINE} />
      <AnimatedPath animatedProps={weight} fill={colors.dumbbell.weight} stroke={colors.background} strokeWidth={DUMBBELL_OUTLINE} strokeLinejoin="round" />
      {stage === 'raised' && (
        <>
          <AnimatedPath animatedProps={far} fill={colors.far} />
          <AnimatedPath animatedProps={near} fill={colors.near} />
          <AnimatedPath animatedProps={accent} fill={colors.accent} />
        </>
      )}
    </>
  );
}

/**
 * Whichever part of the body is this far from the camera right now. The slots are drawn furthest
 * first, and the parts move between them as they pass in front of each other. Colors can't follow
 * them, so every slot has each color laid over the last: the far shade, the near shade let through
 * by how near the part is, and the accent, which is only drawn for a highlighted part. A hand with
 * a thumb has the lines between its fingers stroked over it, and a hand holding a dumbbell has a
 * half of it either side. The clip's
 * trail goes under whichever slot holds the part it traces, and its phone with the part it's on. The
 * back of a band goes under the slot the frame says (`bandSlot`): a mini band under the legs it's round.
 */
function Slot({
  frame,
  index,
  trail,
  trailed,
  phone,
  dumbbells,
  bands,
  colors,
}: {
  frame: SharedValue<FigureFrame>;
  index: number;
  trail: string;
  trailed?: Part;
  phone: boolean;
  dumbbells: boolean;
  bands: boolean;
  colors: FigurePalette;
}) {
  const path = useAnimatedProps(() => {
    const slot = frame.get().slots[index];
    return { d: slot.part === trailed && !slot.hand ? trail : '' };
  });
  const band = useAnimatedProps(() => {
    const f = frame.get();
    return { d: f.bandSlot === index ? f.bandBehind : '' };
  });
  const outline = useAnimatedProps(() => ({ d: frame.get().slots[index].outline }));
  const far = useAnimatedProps(() => {
    const slot = frame.get().slots[index];
    return { d: slot.accent ? '' : slot.d };
  });
  const near = useAnimatedProps(() => {
    const slot = frame.get().slots[index];
    return { d: slot.accent ? '' : slot.d, fillOpacity: slot.shade };
  });
  const accent = useAnimatedProps(() => {
    const slot = frame.get().slots[index];
    return { d: slot.accent ? slot.d : '' };
  });
  const fingers = useAnimatedProps(() => ({ d: frame.get().slots[index].fingers }));

  return (
    <>
      {bands && <AnimatedPath animatedProps={band} fill="none" stroke={colors.strap} strokeWidth={7} strokeLinejoin="round" strokeLinecap="round" />}
      <AnimatedPath animatedProps={path} fill="none" stroke={colors.accent} strokeWidth={5} strokeDasharray="2 12" strokeLinecap="round" opacity={0.8} />
      {phone && <PhoneLayer frame={frame} index={index} over={false} colors={colors} />}
      {dumbbells && <DumbbellLayer frame={frame} index={index} stage="under" colors={colors} />}
      <AnimatedPath animatedProps={outline} fill="none" stroke={colors.background} strokeWidth={2 * OUTLINE} strokeLinejoin="round" />
      <AnimatedPath animatedProps={far} fill={colors.far} />
      <AnimatedPath animatedProps={near} fill={colors.near} />
      <AnimatedPath animatedProps={accent} fill={colors.accent} />
      <AnimatedPath animatedProps={fingers} fill="none" stroke={colors.background} strokeWidth={FINGER_LINE} strokeLinecap="round" />
      {dumbbells && <DumbbellLayer frame={frame} index={index} stage="raised" colors={colors} />}
      {dumbbells && <DumbbellLayer frame={frame} index={index} stage="over" colors={colors} />}
      {phone && <PhoneLayer frame={frame} index={index} over colors={colors} />}
    </>
  );
}

/** Says a test needs a second person, who isn't drawn. */
function PartnerBadge({ colors }: { colors: FigurePalette }) {
  return (
    <View style={[styles.badge, { backgroundColor: colors.badge.background }]}>
      <SymbolView name={{ ios: 'person.2.fill', android: 'group' }} size={16} tintColor={colors.badge.text} />
      <Text style={[styles.badgeText, { color: colors.badge.text }]}>With a partner</Text>
    </View>
  );
}

/**
 * A clip drawn from its camera. Plays, pauses and holds still for reduced motion as `useClipTime` says.
 */
export function ExerciseFigure3D({
  clip,
  playing = true,
  paused = false,
  still = false,
}: {
  clip: Clip3D;
  playing?: boolean;
  paused?: boolean;
  still?: boolean;
}) {
  const scheme = useColorScheme();
  const studio = useExperimentalUi();
  const colors = studio ? PALETTES[scheme === 'dark' ? 'dark' : 'light'] : PALETTES.classic;
  const time = useClipTime(clip, playing, paused, still);
  const stage = useMemo(() => stageClip(clip), [clip]);
  const view = stage.view;
  // One for each part of the body, and each hand or thumb the clip draws on its own.
  const slots = useMemo(() => Array.from({ length: figureSlotCount(clip) }, (_, index) => index), [clip]);
  const staticScenery = useMemo(() => stage.scenery.filter((face) => !face.depthSort), [stage.scenery]);
  const depthScenery = useMemo(() => stage.scenery.filter((face) => face.depthSort), [stage.scenery]);

  const frame = useDerivedValue(() => frameAt(clip, view, time.get()));
  const shadow = useAnimatedProps(() => ({ d: frame.get().shadow }));
  const strap = useAnimatedProps(() => ({ d: frame.get().strap }));
  const floor = useAnimatedProps(() => ({ d: frame.get().floor }));

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={clip.partner ? 'Animated demonstration, done with a partner' : 'Animated demonstration'}
      style={[styles.scene, { backgroundColor: colors.background }]}>
      <Svg width="100%" height="100%" viewBox={stage.viewBox}>
        {/* Outlined in its own color, which rounds its corners and gives it an edge when the camera is level with the floor. */}
        <Path d={stage.mat} fill={colors.mat} stroke={colors.mat} strokeWidth={10} strokeLinejoin="round" />
        {/* Under a figure the camera follows, lines across the mat slide by as it goes. */}
        {clip.follow && <AnimatedPath animatedProps={floor} fill="none" stroke={colors.scenery.mid} strokeWidth={FLOOR_LINE} strokeLinecap="round" />}
        <AnimatedPath animatedProps={shadow} fill={colors.shadow} opacity={0.14} />
        {/* Outlined in its own color, which closes the hairline gaps between the sides of a block. */}
        {staticScenery.map((face, i) => {
          const fill = (face.color === 'blue' ? colors.blueBlock : colors.scenery)[face.tone];
          return <Path key={i} d={face.d} fill={fill} stroke={fill} strokeWidth={2} strokeLinejoin="round" />;
        })}
        {depthScenery.map((face, i) => (
          <DepthSceneryFace key={`under-${i}`} frame={frame} after={-1} face={face} colors={colors} />
        ))}
        {stage.tape.strip !== '' && (
          <>
            <Path d={stage.tape.strip} fill={colors.tape.strip} stroke={colors.tape.strip} strokeWidth={1} strokeLinejoin="round" />
            <Path d={stage.tape.marks} stroke={colors.tape.marks} strokeWidth={1.5} />
          </>
        )}
        {slots.map((index) => (
          <SlotWithScenery
            key={index}
            frame={frame}
            index={index}
            trail={stage.trail}
            trailed={trailedPart(clip.trail)}
            phone={clip.phone !== undefined}
            dumbbells={clip.dumbbells !== undefined}
            bands={clip.miniBand !== undefined || clip.handBand !== undefined}
            depthScenery={depthScenery}
            colors={colors}
          />
        ))}
        {(clip.strap || clip.miniBand || clip.handBand) && <AnimatedPath animatedProps={strap} fill="none" stroke={colors.strap} strokeWidth={7} strokeLinejoin="round" strokeLinecap="round" />}
      </Svg>
      {clip.partner && <PartnerBadge colors={colors} />}
    </View>
  );
}

function DepthSceneryFace({
  frame,
  after,
  face,
  colors,
}: {
  frame: SharedValue<FigureFrame>;
  after: number;
  face: SceneryFace;
  colors: FigurePalette;
}) {
  const props = useAnimatedProps(() => ({ d: frame.get().sceneryAfter === after ? face.d : '' }));
  const fill = (face.color === 'blue' ? colors.blueBlock : colors.scenery)[face.tone];
  return <AnimatedPath animatedProps={props} fill={fill} stroke={fill} strokeWidth={2} strokeLinejoin="round" />;
}

function SlotWithScenery({
  depthScenery,
  ...props
}: Parameters<typeof Slot>[0] & { depthScenery: SceneryFace[] }) {
  return (
    <>
      <Slot {...props} />
      {depthScenery.map((face, i) => (
        <DepthSceneryFace key={i} frame={props.frame} after={props.index} face={face} colors={props.colors} />
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  scene: {
    ...StyleSheet.absoluteFill,
  },
  badge: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 6,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: 600,
  },
});
