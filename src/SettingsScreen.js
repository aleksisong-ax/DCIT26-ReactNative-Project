import React from 'react';
import { StyleSheet } from 'react-native';
import {
  ThemedPressable as Pressable,
  ThemedScrollView as ScrollView,
  ThemedText as Text,
  ThemedView as View,
} from './ThemeRuntime';
import AppIcon from './AppIcon';
import { useAudio } from './AudioRuntime';
import { interaction, palette } from './designTokens';
import useReducedMotion from './useReducedMotion';
import useResponsiveLayout from './responsive';

function SettingsToggle({ title, subtitle, enabled, onChange }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={title}
      accessibilityHint={subtitle}
      accessibilityState={{ checked: enabled }}
      onPress={() => onChange?.(!enabled)}
      style={({ pressed, hovered, focused }) => [
        styles.toggle,
        hovered && styles.toggleHovered,
        focused && interaction.focus,
        pressed && interaction.pressed,
      ]}
    >
      <View style={styles.toggleCopy}>
        <Text style={styles.toggleTitle}>{title}</Text>
        <Text style={styles.toggleSubtitle}>{subtitle}</Text>
      </View>
      <View style={[styles.toggleTrack, enabled && styles.toggleTrackOn]}>
        <View style={[styles.toggleThumb, enabled && styles.toggleThumbOn]} />
      </View>
    </Pressable>
  );
}

function AppearanceControls({ mode, systemThemeName, onChange }) {
  const followsSystem = mode === 'system';
  const darkModeEnabled = followsSystem
    ? systemThemeName === 'dark'
    : mode === 'dark';

  return (
    <View style={styles.controls}>
      <SettingsToggle
        title="Dark mode"
        subtitle={darkModeEnabled
          ? 'On. Turn off to switch to light mode.'
          : 'Off. Turn on to switch to dark mode.'}
        enabled={darkModeEnabled}
        onChange={(enabled) => onChange?.(enabled ? 'dark' : 'light')}
      />
      <View style={styles.divider} />
      <SettingsToggle
        title="Follow device appearance"
        subtitle="Match your phone or browser's light or dark setting."
        enabled={followsSystem}
        onChange={(enabled) => {
          if (enabled) onChange?.('system');
          else onChange?.(darkModeEnabled ? 'dark' : 'light');
        }}
      />
    </View>
  );
}

function SettingsAction({ icon, title, subtitle, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${subtitle}`}
      onPress={onPress}
      style={({ pressed, hovered, focused }) => [
        styles.action,
        hovered && interaction.hovered,
        focused && interaction.focus,
        pressed && interaction.pressed,
      ]}
    >
      <View style={styles.actionIcon}>
        <AppIcon name={icon} size={18} color="#5d38c7" />
      </View>
      <View style={styles.actionCopy}>
        <Text style={styles.actionTitle}>{title}</Text>
        <Text style={styles.actionSubtitle}>{subtitle}</Text>
      </View>
      <AppIcon name="arrow-right" size={16} color="#87779d" />
    </Pressable>
  );
}

export default function SettingsScreen({
  themeMode = 'light',
  systemThemeName = 'light',
  onThemeModeChange,
  themeSaveMessage = '',
  onOpenMaterials,
  onOpenCloudSettings,
}) {
  const layout = useResponsiveLayout();
  const reducedMotion = useReducedMotion();
  const {
    tapSoundsEnabled,
    ambientEnabled,
    audioSaveMessage,
    setTapSoundsEnabled,
    setAmbientEnabled,
  } = useAudio();

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.page,
        {
          paddingHorizontal: layout.pagePadding,
          paddingBottom: 116,
          maxWidth: layout.contentMaxWidth,
        },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <View style={styles.headerIcon}>
          <AppIcon name="settings-2" size={20} color="#5d38c7" />
        </View>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>PERSONALIZE STUDYPREP</Text>
          <Text style={styles.pageTitle}>Settings</Text>
          <Text style={styles.pageSubtitle}>Appearance, sound, and account preferences.</Text>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeading}>
          <View style={styles.cardIcon}>
            <AppIcon name="sun" size={18} color="#5d38c7" />
          </View>
          <View style={styles.cardCopy}>
            <Text style={styles.cardTitle}>Appearance</Text>
            <Text style={styles.cardSubtitle}>Choose the look that feels comfortable.</Text>
          </View>
        </View>
        <AppearanceControls
          mode={themeMode}
          systemThemeName={systemThemeName}
          onChange={onThemeModeChange}
        />
        <Text style={styles.helpText}>
          Dark mode overrides the device setting. Turn on Follow device appearance to return to System mode.
        </Text>
        {themeSaveMessage ? (
          <Text accessibilityLiveRegion="polite" style={styles.message}>
            {themeSaveMessage}
          </Text>
        ) : null}
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeading}>
          <View style={styles.cardIcon}>
            <AppIcon name="volume-2" size={18} color="#5d38c7" />
          </View>
          <View style={styles.cardCopy}>
            <Text style={styles.cardTitle}>Sound</Text>
            <Text style={styles.cardSubtitle}>Optional audio cues and ambient study sound.</Text>
          </View>
        </View>
        <SettingsToggle
          title="Tap sound cues"
          subtitle="Soft tap cue; uses your device volume and silent mode."
          enabled={tapSoundsEnabled}
          onChange={setTapSoundsEnabled}
        />
        <View style={styles.divider} />
        <SettingsToggle
          title="Ambient background"
          subtitle="Loop a gentle study pad while the app is open. Off by default; pauses when the app is backgrounded."
          enabled={ambientEnabled}
          onChange={setAmbientEnabled}
        />
        {audioSaveMessage ? (
          <Text accessibilityLiveRegion="polite" style={styles.message}>
            {audioSaveMessage}
          </Text>
        ) : null}
      </View>

      <View style={styles.accountCard}>
        <SettingsAction
          icon="book-open-text"
          title="Your materials"
          subtitle="Open saved notes, flashcards, and quizzes."
          onPress={onOpenMaterials}
        />
        <View style={styles.accountDivider} />
        <SettingsAction
          icon="cloud"
          title="Cloud account & AI"
          subtitle="Manage optional cloud sync and account access."
          onPress={onOpenCloudSettings}
        />
      </View>

      <View style={styles.accessibilityCard}>
        <View style={styles.accessibilityIcon}>
          <AppIcon name="accessibility" size={18} color="#5d38c7" />
        </View>
        <View style={styles.accessibilityCopy}>
          <Text style={styles.accessibilityTitle}>Motion &amp; accessibility</Text>
          <Text style={styles.accessibilityText}>Animations follow your device’s reduced-motion preference.</Text>
        </View>
        <Text style={styles.preferenceValue}>{reducedMotion ? 'Reduced' : 'Standard'}</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  page: { width: '100%', alignSelf: 'center', paddingTop: 22, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 3 },
  headerIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: '#f0eafd' },
  headerCopy: { flex: 1, minWidth: 0 },
  eyebrow: { color: '#806d9b', fontSize: 9, lineHeight: 13, fontWeight: '800', letterSpacing: 1.15 },
  pageTitle: { color: '#27193c', fontSize: 26, lineHeight: 32, fontWeight: '800', letterSpacing: -0.8, marginTop: 3 },
  pageSubtitle: { color: '#7f748b', fontSize: 12, lineHeight: 18, marginTop: 4 },
  card: { padding: 14, gap: 10, borderWidth: 1, borderColor: '#eee8f3', borderRadius: 16, backgroundColor: '#fbfafc' },
  cardHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#f0eafd' },
  cardCopy: { flex: 1, minWidth: 0 },
  cardTitle: { color: '#372a45', fontSize: 12, lineHeight: 16, fontWeight: '800' },
  cardSubtitle: { color: '#897e94', fontSize: 9, lineHeight: 14, marginTop: 2 },
  controls: { gap: 2 },
  toggle: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 7, borderRadius: 11 },
  toggleHovered: { backgroundColor: '#f7f4fa' },
  toggleCopy: { flex: 1, minWidth: 0 },
  toggleTitle: { color: '#372a45', fontSize: 11, lineHeight: 15, fontWeight: '800' },
  toggleSubtitle: { color: '#897e94', fontSize: 9, lineHeight: 14, marginTop: 2 },
  toggleTrack: { width: 48, height: 28, justifyContent: 'center', padding: 3, borderWidth: 1, borderColor: '#ded6e9', borderRadius: 14, backgroundColor: '#efebf4' },
  toggleTrackOn: { borderColor: palette.brand, backgroundColor: palette.brand },
  toggleThumb: { width: 20, height: 20, alignSelf: 'flex-start', borderRadius: 10, backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 2, elevation: 1 },
  toggleThumbOn: { alignSelf: 'flex-end' },
  divider: { height: 1, backgroundColor: '#f0ebf4' },
  helpText: { color: '#6d5f7b', fontSize: 9, lineHeight: 14 },
  message: { color: '#a32242', fontSize: 9, lineHeight: 14, fontWeight: '700' },
  accountCard: { paddingHorizontal: 13, borderWidth: 1, borderColor: '#eee8f3', borderRadius: 16, backgroundColor: '#fff' },
  action: { minHeight: 70, flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 10 },
  actionIcon: { width: 39, height: 39, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: '#f0eafd' },
  actionCopy: { flex: 1, minWidth: 0 },
  actionTitle: { color: '#372a45', fontSize: 12, lineHeight: 16, fontWeight: '800' },
  actionSubtitle: { color: '#897e94', fontSize: 9, lineHeight: 14, marginTop: 3 },
  accountDivider: { height: 1, marginLeft: 50, backgroundColor: '#f0ebf4' },
  accessibilityCard: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: '#f7f4fa' },
  accessibilityIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: '#ebe3f8' },
  accessibilityCopy: { flex: 1, minWidth: 0 },
  accessibilityTitle: { color: '#49395a', fontSize: 10, lineHeight: 14, fontWeight: '800' },
  accessibilityText: { color: '#837791', fontSize: 8, lineHeight: 12, marginTop: 3 },
  preferenceValue: { color: '#6d5a84', fontSize: 8, lineHeight: 12, fontWeight: '800' },
});
