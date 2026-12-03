import React, { useEffect, useState } from 'react';
import { StyleSheet, View as NativeView } from 'react-native';
import {
  ThemedPressable as Pressable,
  ThemedScrollView as ScrollView,
  ThemedText as Text,
  ThemedView as View,
  useTheme,
} from './ThemeRuntime';
import AppIcon from './AppIcon';
import { useAudio } from './AudioRuntime';
import { interaction, palette } from './designTokens';
import useReducedMotion from './useReducedMotion';
import useResponsiveLayout from './responsive';
import { loadStoredSession } from './studyPrepApi';

function SettingsToggle({ title, enabled, onChange }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={title}
      accessibilityState={{ checked: enabled }}
      onPress={() => onChange?.(!enabled)}
      style={({ pressed, hovered }) => [
        styles.toggle,
        hovered && styles.toggleHovered,
        pressed && interaction.pressed,
      ]}
    >
      {({ focused }) => (
        <>
          <View style={styles.toggleCopy}>
            <Text style={styles.toggleTitle}>{title}</Text>
          </View>
          <View style={[styles.toggleTrack, enabled && styles.toggleTrackOn]}>
            <NativeView style={[styles.toggleThumb, enabled && styles.toggleThumbOn]} />
            {focused ? (
              <NativeView
                pointerEvents="none"
                style={[styles.toggleTrackFocusRing, { borderColor: theme.focus }]}
              />
            ) : null}
          </View>
        </>
      )}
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
        enabled={darkModeEnabled}
        onChange={(enabled) => onChange?.(enabled ? 'dark' : 'light')}
      />
      <View style={styles.divider} />
      <SettingsToggle
        title="Follow device appearance"
        enabled={followsSystem}
        onChange={(enabled) => {
          if (enabled) onChange?.('system');
          else onChange?.(darkModeEnabled ? 'dark' : 'light');
        }}
      />
    </View>
  );
}

function SettingsAction({ icon, title, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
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
  const [cloudSession, setCloudSession] = useState(null);
  const [cloudSessionLoading, setCloudSessionLoading] = useState(true);

  useEffect(() => {
    let active = true;
    loadStoredSession()
      .then((session) => {
        if (active) setCloudSession(session?.token ? session : null);
      })
      .finally(() => {
        if (active) setCloudSessionLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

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
        </View>
      </View>

      <View style={styles.cloudAccountCard}>
        <View style={styles.cloudAccountHeading}>
          <View style={styles.cloudAccountIcon}>
            <AppIcon name="cloud" size={18} color="#5d38c7" />
          </View>
          <View style={styles.cloudAccountCopy}>
            <Text style={styles.cloudAccountTitle}>
              {cloudSessionLoading
                ? 'Checking cloud account…'
                : cloudSession
                  ? 'Cloud account connected'
                  : 'Cloud account not connected'}
            </Text>
            {cloudSession?.user?.email ? (
              <Text numberOfLines={1} style={styles.cloudAccountEmail}>
                {cloudSession.user.email}
              </Text>
            ) : null}
          </View>
        </View>
        <Text style={styles.cloudAccountNotice}>
          Gemini is restricted to 18+ professional/business learning, with explicit consent for each request.
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cloud account & AI settings"
          onPress={onOpenCloudSettings}
          style={({ pressed, hovered, focused }) => [
            styles.cloudSettingsButton,
            hovered && styles.cloudSettingsButtonHovered,
            focused && interaction.focus,
            pressed && interaction.pressed,
          ]}
        >
          <Text style={styles.cloudSettingsButtonText}>Cloud account &amp; AI settings</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeading}>
          <View style={styles.cardIcon}>
            <AppIcon name="sun" size={18} color="#5d38c7" />
          </View>
          <View style={styles.cardCopy}>
            <Text style={styles.cardTitle}>Appearance</Text>
          </View>
        </View>
        <AppearanceControls
          mode={themeMode}
          systemThemeName={systemThemeName}
          onChange={onThemeModeChange}
        />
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
          </View>
        </View>
        <SettingsToggle
          title="Tap sound cues"
          enabled={tapSoundsEnabled}
          onChange={setTapSoundsEnabled}
        />
        <View style={styles.divider} />
        <SettingsToggle
          title="Ambient background"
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
          onPress={onOpenMaterials}
        />
      </View>

      <View style={styles.accessibilityCard}>
        <View style={styles.accessibilityIcon}>
          <AppIcon name="accessibility" size={18} color="#5d38c7" />
        </View>
        <View style={styles.accessibilityCopy}>
          <Text style={styles.accessibilityTitle}>Motion &amp; accessibility</Text>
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
  card: { padding: 14, gap: 10, borderWidth: 1, borderColor: '#eee8f3', borderRadius: 16, backgroundColor: '#fbfafc' },
  cardHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#f0eafd' },
  cardCopy: { flex: 1, minWidth: 0 },
  cardTitle: { color: '#372a45', fontSize: 12, lineHeight: 16, fontWeight: '800' },
  controls: { gap: 2 },
  toggle: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 7, borderRadius: 11 },
  toggleHovered: { backgroundColor: '#f7f4fa' },
  toggleCopy: { flex: 1, minWidth: 0 },
  toggleTitle: { color: '#372a45', fontSize: 11, lineHeight: 15, fontWeight: '800' },
  toggleTrack: { position: 'relative', width: 48, height: 28, justifyContent: 'center', padding: 3, borderWidth: 1, borderColor: '#ded6e9', borderRadius: 14, backgroundColor: '#efebf4' },
  toggleTrackFocusRing: { position: 'absolute', top: -4, right: -4, bottom: -4, left: -4, borderWidth: 2, borderRadius: 18 },
  toggleTrackOn: { borderColor: palette.brand, backgroundColor: palette.brand },
  toggleThumb: { width: 20, height: 20, alignSelf: 'flex-start', borderRadius: 10, backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 2, elevation: 1 },
  toggleThumbOn: { alignSelf: 'flex-end' },
  divider: { height: 1, backgroundColor: '#f0ebf4' },
  message: { color: '#a32242', fontSize: 9, lineHeight: 14, fontWeight: '700' },
  cloudAccountCard: { padding: 14, gap: 9, borderWidth: 1, borderColor: '#e8e0f0', borderRadius: 16, backgroundColor: '#fbf9fd' },
  cloudAccountHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cloudAccountIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#f0eafd' },
  cloudAccountCopy: { flex: 1, minWidth: 0 },
  cloudAccountTitle: { color: '#251a36', fontSize: 12, lineHeight: 16, fontWeight: '800' },
  cloudAccountEmail: { color: '#5c4b73', fontSize: 10, lineHeight: 14, marginTop: 3 },
  cloudAccountNotice: { color: '#6d617b', fontSize: 9, lineHeight: 14 },
  cloudSettingsButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#f0eafd' },
  cloudSettingsButtonHovered: { backgroundColor: '#e9e0f5' },
  cloudSettingsButtonText: { color: '#5d38c7', fontSize: 11, lineHeight: 15, fontWeight: '800', textAlign: 'center' },
  accountCard: { paddingHorizontal: 13, borderWidth: 1, borderColor: '#eee8f3', borderRadius: 16, backgroundColor: '#fff' },
  action: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 8 },
  actionIcon: { width: 39, height: 39, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: '#f0eafd' },
  actionCopy: { flex: 1, minWidth: 0 },
  actionTitle: { color: '#372a45', fontSize: 12, lineHeight: 16, fontWeight: '800' },
  accessibilityCard: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: '#f7f4fa' },
  accessibilityIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: '#ebe3f8' },
  accessibilityCopy: { flex: 1, minWidth: 0 },
  accessibilityTitle: { color: '#49395a', fontSize: 10, lineHeight: 14, fontWeight: '800' },
  preferenceValue: { color: '#6d5a84', fontSize: 8, lineHeight: 12, fontWeight: '800' },
});
