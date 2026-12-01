import React, { useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  DefaultLayout,
  VideoPlayer,
  VideoProvider,
  type SubtitleFile,
  type VideoPlayerSource,
} from 'react-native-video-toolkit';
import type { SubtitleStyle } from 'react-native-video';
import { APP_PORTAL_HOST } from '../../constants';

/**
 * react-native-video's native features through the toolkit: its own fullscreen
 * (`fullscreenMode: 'native'`), subtitles it draws and styles (`theme.subtitles`), and native audio
 * and quality tracks in the settings menu.
 */

const resolveAsset = Image.resolveAssetSource as typeof Image.resolveAssetSource | undefined;
const bundled = (file: number) => resolveAsset?.(file)?.uri ?? '';
const localSubtitles = (
  [
    { label: 'English', language: 'en', type: 'vtt', uri: bundled(require('../../assets/subtitles/en.vtt')) },
    { label: 'العربية', language: 'ar', type: 'vtt', uri: bundled(require('../../assets/subtitles/ar.vtt')) },
  ] satisfies SubtitleFile[]
).filter((file) => file.uri !== '');

const SOURCES: { title: string; source: VideoPlayerSource }[] = [
  // Repros for react-native-video 7.0.0-rc.0 bugs on iOS (Android plays both correctly):
  // - an MP4's subtitle file is skipped ("Operation Stopped") when its host ignores HTTP Range
  //   requests, as Akamai's does; the same bytes bundled with the app load;
  // - an HLS source with subtitle files ends at the files' last cue: compare "HLS - Tears of Steel"
  //   below (bundled files end at 0:31) with this stream without them.
  {
    title: 'Repro: MP4 + remote VTT',
    source: {
      uri: require('../../../assets/test.mp4'),
      externalSubtitles: [
        {
          label: 'Akamai (ignores Range)',
          language: 'en',
          type: 'vtt',
          uri: 'https://dash.akamaized.net/akamai/test/caption_test/ElephantsDream/ElephantsDream_en.vtt',
        },
        {
          label: 'Same file, bundled',
          language: 'fr',
          type: 'vtt',
          uri: bundled(require('../../assets/subtitles/ElephantsDream_en.vtt')),
        },
      ],
    },
  },
  {
    title: 'Repro: HLS, no subtitle files',
    source: {
      uri: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8',
    },
  },
  {
    // WebVTT renditions, CEA-608 captions and a ladder of qualities, all from the stream
    title: 'HLS - Bipbop',
    source: {
      uri: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8',
    },
  },
  {
    // Subtitle files bundled with the app, over a multi-quality stream
    title: 'HLS - Tears of Steel',
    source: {
      uri: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8',
      externalSubtitles: localSubtitles,
    },
  },
  {
    title: 'local MP4',
    source: { uri: require('../../../assets/test.mp4'), externalSubtitles: localSubtitles },
  },
];

// Colours are alpha-first: #AARRGGBB
const SUBTITLE_STYLES: { title: string; style: SubtitleStyle }[] = [
  { title: 'Platform default', style: {} },
  { title: 'Large yellow', style: { fontScale: 1.5, foregroundColor: '#FFFFFF00' } },
  { title: 'Outlined', style: { edgeType: 'outline', edgeColor: '#FF000000', backgroundColor: '#00000000' } },
  { title: 'Boxed', style: { backgroundColor: '#C0000000', foregroundColor: '#FFFFFFFF' } },
];

const Choices = ({
  label,
  options,
  selected,
  onSelect,
  testIDPrefix,
}: {
  label: string;
  options: string[];
  selected: number;
  onSelect: (index: number) => void;
  testIDPrefix: string;
}) => (
  <View style={styles.section}>
    <Text style={styles.sectionTitle}>{label}</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {options.map((option, index) => (
        <TouchableOpacity
          key={option}
          testID={`${testIDPrefix}-${index}`}
          accessibilityRole="button"
          accessibilityState={{ selected: index === selected }}
          style={[styles.chip, index === selected && styles.chipSelected]}
          onPress={() => onSelect(index)}>
          <Text style={[styles.chipText, index === selected && styles.chipTextSelected]}>{option}</Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  </View>
);

export default function NativeScreen() {
  const [sourceIndex, setSourceIndex] = useState(0);
  const [styleIndex, setStyleIndex] = useState(0);
  const current = SOURCES[sourceIndex]!;

  return (
    <VideoProvider
      portalHost={APP_PORTAL_HOST}
      config={{ fullscreenMode: 'native', enablePictureInPicture: true }}
      theme={{ subtitles: SUBTITLE_STYLES[styleIndex]!.style }}>
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.header}>
          <Text style={styles.title}>Native</Text>
          <Text style={styles.subtitle}>
            Fullscreen, subtitles, audio and quality handled by react-native-video itself
          </Text>
        </View>
        <Choices
          label="Source"
          options={SOURCES.map((item) => item.title)}
          selected={sourceIndex}
          onSelect={setSourceIndex}
          testIDPrefix="native-source"
        />
        <VideoPlayer key={sourceIndex} source={current.source}>
          <DefaultLayout title={current.title} />
        </VideoPlayer>
        <Choices
          label="Subtitle style"
          options={SUBTITLE_STYLES.map((item) => item.title)}
          selected={styleIndex}
          onSelect={setStyleIndex}
          testIDPrefix="native-subtitle-style"
        />
        <Text style={styles.hint}>
          • Fullscreen opens the platform's own player, with its controls{'\n'}• Subtitles, audio and quality are in the
          settings menu{'\n'}• iOS plays only WebVTT subtitle files
        </Text>
      </SafeAreaView>
    </VideoProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  header: { paddingHorizontal: 16, paddingVertical: 12 },
  title: { fontSize: 24, fontWeight: 'bold', color: '#fff' },
  subtitle: { fontSize: 14, color: '#aaa', marginTop: 4 },
  section: { paddingVertical: 8 },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#aaa',
    paddingHorizontal: 16,
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  row: { gap: 8, paddingHorizontal: 16 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, backgroundColor: '#222' },
  chipSelected: { backgroundColor: '#0a84ff' },
  chipText: { color: '#ddd', fontSize: 14 },
  chipTextSelected: { color: '#fff', fontWeight: '600' },
  hint: { color: '#888', fontSize: 13, lineHeight: 20, padding: 16 },
});
