import React, { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import AppIcon from './AppIcon';
import { interaction, palette, radii } from './designTokens';
import useReducedMotion from './useReducedMotion';
import useResponsiveLayout from './responsive';

const PROFILE_NAME_KEY = '@studyprep/profile-name-v1';
const MAX_PROFILE_NAME_LENGTH = 32;

function SettingAction({ icon, title, subtitle, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${subtitle}`}
      onPress={onPress}
      style={({ pressed, hovered, focused }) => [
        styles.settingAction,
        hovered && interaction.hovered,
        focused && interaction.focus,
        pressed && interaction.pressed,
      ]}
    >
      <View style={styles.settingIcon}>
        <AppIcon name={icon} size={19} color="#5d38c7" />
      </View>
      <View style={styles.settingCopy}>
        <Text style={styles.settingTitle}>{title}</Text>
        <Text style={styles.settingSubtitle}>{subtitle}</Text>
      </View>
      <AppIcon name="arrow-right" size={16} color="#87779d" />
    </Pressable>
  );
}

export default function ProfileSettings({
  onBack,
  onOpenMaterials,
  onOpenCloudSettings,
}) {
  const layout = useResponsiveLayout();
  const reducedMotion = useReducedMotion();
  const [displayName, setDisplayName] = useState('Learner');
  const [nameDraft, setNameDraft] = useState('Learner');
  const [loadingName, setLoadingName] = useState(true);
  const [savingName, setSavingName] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(PROFILE_NAME_KEY)
      .then((storedName) => {
        if (!active || typeof storedName !== 'string' || !storedName.trim()) return;
        const normalizedName = storedName.trim().slice(0, MAX_PROFILE_NAME_LENGTH);
        setDisplayName(normalizedName);
        setNameDraft(normalizedName);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingName(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function saveProfileName() {
    const normalizedName = nameDraft.trim().replace(/\s+/g, ' ').slice(0, MAX_PROFILE_NAME_LENGTH);
    if (!normalizedName) {
      setNameDraft(displayName);
      setSaveMessage('Enter a name before saving.');
      return;
    }

    setSavingName(true);
    setSaveMessage('');
    try {
      await AsyncStorage.setItem(PROFILE_NAME_KEY, normalizedName);
      setDisplayName(normalizedName);
      setNameDraft(normalizedName);
      setSaveMessage('Saved on this device.');
    } catch {
      setSaveMessage('Could not save your profile name. Try again.');
    } finally {
      setSavingName(false);
    }
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.page,
        {
          paddingHorizontal: layout.pagePadding,
          paddingBottom: 42,
          maxWidth: layout.contentMaxWidth,
        },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to home"
          onPress={onBack}
          style={({ pressed, hovered, focused }) => [
            styles.backButton,
            hovered && interaction.hovered,
            focused && interaction.focus,
            pressed && interaction.pressed,
          ]}
        >
          <AppIcon name="arrow-left" size={18} color="#5030b7" />
        </Pressable>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>YOUR ACCOUNT</Text>
          <Text style={styles.pageTitle}>Profile &amp; settings</Text>
          <Text style={styles.pageSubtitle}>Manage your learner profile and app settings.</Text>
        </View>
      </View>

      <View style={styles.profileCard}>
        <View style={styles.avatar}>
          <AppIcon name="user-round" size={27} color="#fff" />
        </View>
        <View style={styles.profileCopy}>
          <Text style={styles.profileEyebrow}>LEARNER PROFILE</Text>
          <Text numberOfLines={1} style={styles.profileName}>{displayName}</Text>
          <Text style={styles.profileMeta}>Saved on this device</Text>
        </View>
        <View style={styles.localBadge}>
          <View style={styles.localDot} />
          <Text style={styles.localBadgeText}>LOCAL</Text>
        </View>
      </View>

      <View style={styles.sectionHeading}>
        <Text style={styles.sectionTitle}>Profile details</Text>
        <Text style={styles.sectionCaption}>PERSONAL</Text>
      </View>
      <View style={styles.nameCard}>
        <Text style={styles.fieldLabel}>Display name</Text>
        <Text style={styles.fieldHint}>Choose how your profile is labelled on this device.</Text>
        <View style={styles.nameInputRow}>
          <TextInput
            accessibilityLabel="Profile display name"
            autoCapitalize="words"
            autoCorrect={false}
            editable={!loadingName && !savingName}
            maxLength={MAX_PROFILE_NAME_LENGTH}
            onChangeText={(value) => {
              setNameDraft(value);
              setSaveMessage('');
            }}
            onSubmitEditing={saveProfileName}
            returnKeyType="done"
            style={styles.nameInput}
            value={nameDraft}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Save profile name"
            accessibilityState={{ disabled: loadingName || savingName }}
            disabled={loadingName || savingName}
            onPress={saveProfileName}
            style={({ pressed, hovered, focused }) => [
              styles.saveButton,
              hovered && !savingName && styles.saveButtonHovered,
              focused && interaction.focus,
              pressed && !savingName && interaction.pressed,
              (loadingName || savingName) && styles.saveButtonDisabled,
            ]}
          >
            <Text style={styles.saveButtonText}>{savingName ? 'Saving…' : 'Save'}</Text>
          </Pressable>
        </View>
        {saveMessage ? (
          <Text accessibilityLiveRegion="polite" style={styles.saveMessage}>
            {saveMessage}
          </Text>
        ) : null}
      </View>

      <View style={styles.sectionHeading}>
        <Text style={styles.sectionTitle}>Settings</Text>
        <Text style={styles.sectionCaption}>APP &amp; ACCOUNT</Text>
      </View>
      <View style={styles.settingsCard}>
        <SettingAction
          icon="book-open-text"
          title="Your materials"
          subtitle="Open your saved notes, flashcards, and quizzes."
          onPress={onOpenMaterials}
        />
        <View style={styles.divider} />
        <SettingAction
          icon="cloud"
          title="Cloud account & AI"
          subtitle="Manage optional cloud sync and account access."
          onPress={onOpenCloudSettings}
        />
      </View>

      <View style={styles.infoCard}>
        <View style={styles.infoIcon}>
          <AppIcon name="settings" size={18} color="#5d38c7" />
        </View>
        <View style={styles.infoCopy}>
          <Text style={styles.infoTitle}>Motion &amp; accessibility</Text>
          <Text style={styles.infoText}>Animations follow your device’s reduced-motion preference.</Text>
        </View>
        <Text style={styles.preferenceValue}>{reducedMotion ? 'Reduced' : 'Standard'}</Text>
      </View>

      <View style={styles.privacyNote}>
        <AppIcon name="info" size={16} color="#6b5687" />
        <Text style={styles.privacyText}>
          Your profile name and materials stay on this device unless you choose to connect an account and enable cloud sync.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  page: { width: '100%', alignSelf: 'center', paddingTop: 22, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 3 },
  backButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e8e0f0',
    borderRadius: 14,
    backgroundColor: '#fff',
  },
  headerCopy: { flex: 1, minWidth: 0 },
  eyebrow: { color: '#806d9b', fontSize: 9, lineHeight: 13, fontWeight: '800', letterSpacing: 1.15 },
  pageTitle: { color: '#27193c', fontSize: 26, lineHeight: 32, fontWeight: '800', letterSpacing: -0.8, marginTop: 3 },
  pageSubtitle: { color: '#7f748b', fontSize: 12, lineHeight: 18, marginTop: 4 },
  profileCard: {
    minHeight: 98,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    padding: 16,
    borderRadius: radii.panel,
    backgroundColor: '#5c38c5',
  },
  avatar: { width: 54, height: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.17)' },
  profileCopy: { flex: 1, minWidth: 0 },
  profileEyebrow: { color: '#ddd2fb', fontSize: 8, lineHeight: 11, fontWeight: '800', letterSpacing: 1.1 },
  profileName: { color: '#fff', fontSize: 19, lineHeight: 24, fontWeight: '800', marginTop: 3 },
  profileMeta: { color: '#ded5f5', fontSize: 10, lineHeight: 14, marginTop: 2 },
  localBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.13)' },
  localDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#9be2bd' },
  localBadgeText: { color: '#fff', fontSize: 7, lineHeight: 10, fontWeight: '800', letterSpacing: 0.8 },
  sectionHeading: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginTop: 5 },
  sectionTitle: { color: '#2c1d40', fontSize: 17, lineHeight: 22, fontWeight: '800', letterSpacing: -0.3 },
  sectionCaption: { color: '#9789a6', fontSize: 8, lineHeight: 12, fontWeight: '800', letterSpacing: 0.9 },
  nameCard: { padding: 15, borderWidth: 1, borderColor: '#eee8f3', borderRadius: 16, backgroundColor: '#fbfafc' },
  fieldLabel: { color: '#3a2d48', fontSize: 12, lineHeight: 16, fontWeight: '800' },
  fieldHint: { color: '#887d92', fontSize: 10, lineHeight: 15, marginTop: 3, marginBottom: 10 },
  nameInputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nameInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#e5deec',
    borderRadius: 12,
    backgroundColor: '#fff',
    color: '#302342',
    fontSize: 13,
  },
  saveButton: { minWidth: 68, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, borderRadius: 12, backgroundColor: palette.brand },
  saveButtonHovered: { backgroundColor: '#4d1dc2' },
  saveButtonDisabled: { opacity: 0.6 },
  saveButtonText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  saveMessage: { color: '#6d5f7b', fontSize: 10, lineHeight: 14, marginTop: 8 },
  settingsCard: { paddingHorizontal: 13, borderWidth: 1, borderColor: '#eee8f3', borderRadius: 16, backgroundColor: '#fff' },
  settingAction: { minHeight: 74, flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 11 },
  settingIcon: { width: 39, height: 39, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: '#f0eafd' },
  settingCopy: { flex: 1, minWidth: 0 },
  settingTitle: { color: '#372a45', fontSize: 12, lineHeight: 16, fontWeight: '800' },
  settingSubtitle: { color: '#897e94', fontSize: 9, lineHeight: 14, marginTop: 3 },
  divider: { height: 1, marginLeft: 50, backgroundColor: '#f0ebf4' },
  infoCard: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: '#f7f4fa' },
  infoIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: '#ebe3f8' },
  infoCopy: { flex: 1, minWidth: 0 },
  infoTitle: { color: '#49395a', fontSize: 10, lineHeight: 14, fontWeight: '800' },
  infoText: { color: '#837791', fontSize: 8, lineHeight: 12, marginTop: 3 },
  preferenceValue: { color: '#6d5a84', fontSize: 8, lineHeight: 12, fontWeight: '800' },
  privacyNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 1, paddingHorizontal: 3 },
  privacyText: { flex: 1, color: '#8b8196', fontSize: 9, lineHeight: 14 },
});
