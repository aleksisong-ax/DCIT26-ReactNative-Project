import React, { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import {
  Image,
  Platform,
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
import {
  deleteProfileAvatar,
  getProfile,
  isApiConfigured,
  loadStoredSession,
  updateProfile,
  uploadProfileAvatar,
} from './studyPrepApi';
import {
  PROFILE_NAME_STORAGE_KEY,
  profileAvatarCacheKey,
} from './profileStorage';

const MAX_PROFILE_NAME_LENGTH = 32;
const MAX_SOURCE_IMAGE_BYTES = 20 * 1024 * 1024;
const MAX_AVATAR_BYTES = 512 * 1024;
const AVATAR_RESIZE_STEPS = [
  { maxDimension: 512, compress: 0.78 },
  { maxDimension: 384, compress: 0.68 },
  { maxDimension: 256, compress: 0.58 },
];

function getImageDimensions(uri) {
  return new Promise((resolve, reject) => {
    Image.getSize(uri, (width, height) => resolve({ width, height }), reject);
  });
}

async function optimizeProfilePicture(uri) {
  const { width, height } = await getImageDimensions(uri);
  if (!width || !height) throw new Error('Could not read the selected picture.');

  for (const step of AVATAR_RESIZE_STEPS) {
    const ratio = Math.min(1, step.maxDimension / Math.max(width, height));
    const resizedWidth = Math.max(1, Math.round(width * ratio));
    const resizedHeight = Math.max(1, Math.round(height * ratio));
    const optimized = await manipulateAsync(
      uri,
      [{ resize: { width: resizedWidth, height: resizedHeight } }],
      { compress: step.compress, format: SaveFormat.JPEG, base64: true },
    );
    const estimatedBytes = Math.ceil((optimized.base64?.length || 0) * 0.75);
    if (optimized.base64 && estimatedBytes <= MAX_AVATAR_BYTES) return optimized;
  }

  throw new Error('Could not reduce that photo below 512 KB. Choose another image.');
}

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
  profilePicture,
  onProfilePictureChange,
  onBack,
  onOpenMaterials,
  onOpenCloudSettings,
  onOpenFriends,
}) {
  const layout = useResponsiveLayout();
  const reducedMotion = useReducedMotion();
  const [displayName, setDisplayName] = useState('Learner');
  const [nameDraft, setNameDraft] = useState('Learner');
  const [loadingName, setLoadingName] = useState(true);
  const [savingName, setSavingName] = useState(false);
  const [session, setSession] = useState(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [savingPicture, setSavingPicture] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [pictureMessage, setPictureMessage] = useState('');
  const [profileSyncMessage, setProfileSyncMessage] = useState('');

  useEffect(() => {
    let active = true;
    async function loadProfile() {
      try {
        const [storedName, storedSession] = await Promise.all([
          AsyncStorage.getItem(PROFILE_NAME_STORAGE_KEY).catch(() => null),
          loadStoredSession(),
        ]);
        if (!active) return;
        if (typeof storedName === 'string' && storedName.trim()) {
          const normalizedName = storedName.trim().slice(0, MAX_PROFILE_NAME_LENGTH);
          setDisplayName(normalizedName);
          setNameDraft(normalizedName);
        }
        setSession(storedSession);
        setLoadingName(false);

        if (!storedSession?.token || !storedSession?.user?.id) {
          onProfilePictureChange?.(null);
          return;
        }

        const cacheKey = profileAvatarCacheKey(storedSession.user.id);
        const cachedPicture = await AsyncStorage.getItem(cacheKey).catch(() => null);
        if (active && cachedPicture) onProfilePictureChange?.(cachedPicture);
        if (!isApiConfigured()) {
          setProfileSyncMessage('Cloud profile is unavailable in this build.');
          return;
        }

        const response = await getProfile(storedSession.token);
        if (!active) return;
        const profile = response?.profile;
        if (typeof profile?.displayName === 'string' && profile.displayName.trim()) {
          const normalizedName = profile.displayName.trim().slice(0, MAX_PROFILE_NAME_LENGTH);
          setDisplayName(normalizedName);
          setNameDraft(normalizedName);
          await AsyncStorage.setItem(PROFILE_NAME_STORAGE_KEY, normalizedName).catch(() => {});
        }
        const picture = profile?.avatarDataUrl || null;
        if (picture) await AsyncStorage.setItem(cacheKey, picture).catch(() => {});
        else await AsyncStorage.removeItem(cacheKey).catch(() => {});
        onProfilePictureChange?.(picture);
        setProfileSyncMessage('');
      } catch {
        if (active) {
          setProfileSyncMessage('Could not refresh your account profile. Showing saved details when available.');
        }
      } finally {
        if (active) {
          setLoadingName(false);
          setLoadingProfile(false);
        }
      }
    }
    loadProfile();
    return () => {
      active = false;
    };
  }, [onProfilePictureChange]);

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
      await AsyncStorage.setItem(PROFILE_NAME_STORAGE_KEY, normalizedName);
      setDisplayName(normalizedName);
      setNameDraft(normalizedName);
      if (session?.token && isApiConfigured()) {
        try {
          await updateProfile(session.token, normalizedName);
          setSaveMessage('Saved to your account and this device.');
        } catch (error) {
          setSaveMessage(`Saved on this device, but account sync failed: ${error.message}`);
        }
      } else {
        setSaveMessage('Saved on this device. Sign in to make it part of your account profile.');
      }
    } catch {
      setSaveMessage('Could not save your profile name. Try again.');
    } finally {
      setSavingName(false);
    }
  }

  async function chooseProfilePicture() {
    if (!session?.token) {
      setPictureMessage('Connect a cloud account first to upload a profile picture.');
      return;
    }
    if (!isApiConfigured()) {
      setPictureMessage('Cloud profile uploads are not configured in this build.');
      return;
    }

    setSavingPicture(true);
    setPictureMessage('');
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled) return;
      const asset = result.assets?.[0];
      if (!asset?.uri) throw new Error('Choose an image file to continue.');
      if (asset.size && asset.size > MAX_SOURCE_IMAGE_BYTES) {
        throw new Error('Choose a picture smaller than 20 MB.');
      }
      if (asset.mimeType && !asset.mimeType.toLowerCase().startsWith('image/')) {
        throw new Error('Choose a JPEG, PNG, or WebP image.');
      }

      const optimized = await optimizeProfilePicture(asset.uri);
      const response = await uploadProfileAvatar(session.token, optimized.uri);
      const picture = response?.profile?.avatarDataUrl ||
        (optimized.base64 ? `data:image/jpeg;base64,${optimized.base64}` : null);
      if (!picture) throw new Error('The upload completed, but the picture preview was missing.');

      await AsyncStorage.setItem(profileAvatarCacheKey(session.user.id), picture);
      onProfilePictureChange?.(picture);
      setPictureMessage('Picture saved to your account. Only accepted friends can view it.');
      setProfileSyncMessage('');
      if (Platform.OS === 'web' && optimized.uri?.startsWith('blob:')) {
        window.URL.revokeObjectURL(optimized.uri);
      }
    } catch (error) {
      setPictureMessage(error?.message || 'Could not upload the profile picture. Try again.');
    } finally {
      setSavingPicture(false);
    }
  }

  async function removeProfilePicture() {
    if (!session?.token || !profilePicture) return;
    setSavingPicture(true);
    setPictureMessage('');
    try {
      await deleteProfileAvatar(session.token);
      await AsyncStorage.removeItem(profileAvatarCacheKey(session.user.id));
      onProfilePictureChange?.(null);
      setPictureMessage('Profile picture removed from your account.');
    } catch (error) {
      setPictureMessage(error?.message || 'Could not remove the profile picture. Try again.');
    } finally {
      setSavingPicture(false);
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
        <View
          style={styles.avatar}
          accessibilityRole="image"
          accessibilityLabel={profilePicture ? 'Profile picture' : 'Default profile picture'}
        >
          {profilePicture ? (
            <Image source={{ uri: profilePicture }} style={styles.avatarImage} />
          ) : (
            <AppIcon name="user-round" size={27} color="#fff" />
          )}
        </View>
        <View style={styles.profileCopy}>
          <Text style={styles.profileEyebrow}>LEARNER PROFILE</Text>
          <Text numberOfLines={1} style={styles.profileName}>{displayName}</Text>
          <Text style={styles.profileMeta}>{session ? 'Account profile' : 'Saved on this device'}</Text>
        </View>
        <View style={[styles.localBadge, session && styles.accountBadge]}>
          <View style={styles.localDot} />
          <Text style={styles.localBadgeText}>{session ? 'ACCOUNT' : 'LOCAL'}</Text>
        </View>
      </View>

      <View style={styles.sectionHeading}>
        <Text style={styles.sectionTitle}>Profile picture</Text>
        <Text style={styles.sectionCaption}>{session ? 'ACCOUNT' : 'OPTIONAL'}</Text>
      </View>
      <View style={styles.pictureCard}>
        <View style={styles.pictureCardIntro}>
          <View style={styles.pictureCardIcon}>
            <AppIcon name="image" size={18} color="#5d38c7" />
          </View>
          <View style={styles.pictureCardCopy}>
            <Text style={styles.pictureCardTitle}>{profilePicture ? 'Update your photo' : 'Add a photo'}</Text>
            <Text style={styles.pictureCardHint}>JPEG, PNG, WebP or HEIC · optimized to a small JPEG before upload.</Text>
          </View>
        </View>
        {loadingProfile ? (
          <Text style={styles.accountStatus}>Checking your account…</Text>
        ) : !session?.token ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Connect a cloud account to upload a profile picture"
            onPress={onOpenCloudSettings}
            style={({ pressed, hovered, focused }) => [
              styles.connectAccountButton,
              hovered && styles.connectAccountButtonHovered,
              focused && interaction.focus,
              pressed && interaction.pressed,
            ]}
          >
            <AppIcon name="cloud" size={16} color="#fff" />
            <Text style={styles.connectAccountText}>Connect cloud account</Text>
          </Pressable>
        ) : !isApiConfigured() ? (
          <Text style={styles.accountStatus}>Cloud profile upload is unavailable in this build.</Text>
        ) : (
          <View style={styles.pictureActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={profilePicture ? 'Change profile picture' : 'Upload profile picture'}
              accessibilityState={{ disabled: savingPicture }}
              disabled={savingPicture}
              onPress={chooseProfilePicture}
              style={({ pressed, hovered, focused }) => [
                styles.uploadPictureButton,
                hovered && !savingPicture && styles.uploadPictureButtonHovered,
                focused && interaction.focus,
                pressed && !savingPicture && interaction.pressed,
                savingPicture && styles.saveButtonDisabled,
              ]}
            >
              <AppIcon name={profilePicture ? 'rotate-ccw' : 'upload'} size={16} color="#fff" />
              <Text style={styles.connectAccountText}>
                {savingPicture ? 'Uploading…' : profilePicture ? 'Change picture' : 'Upload picture'}
              </Text>
            </Pressable>
            {profilePicture ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Remove profile picture"
                accessibilityState={{ disabled: savingPicture }}
                disabled={savingPicture}
                onPress={removeProfilePicture}
                style={({ pressed, hovered, focused }) => [
                  styles.removePictureButton,
                  hovered && styles.removePictureButtonHovered,
                  focused && interaction.focus,
                  pressed && interaction.pressed,
                ]}
              >
                <AppIcon name="trash-2" size={15} color="#8f3553" />
                <Text style={styles.removePictureText}>Remove</Text>
              </Pressable>
            ) : null}
          </View>
        )}
        <Text style={styles.picturePrivacy}>
          {session
            ? 'Stored with your account and visible only to accepted friends. There is no public profile directory.'
            : 'Profile pictures are account-based so they can follow you across devices.'}
        </Text>
        {pictureMessage ? (
          <Text accessibilityLiveRegion="polite" style={styles.pictureMessage}>{pictureMessage}</Text>
        ) : null}
        {profileSyncMessage ? (
          <Text accessibilityLiveRegion="polite" style={styles.profileSyncMessage}>{profileSyncMessage}</Text>
        ) : null}
      </View>

      <View style={styles.sectionHeading}>
        <Text style={styles.sectionTitle}>Profile details</Text>
        <Text style={styles.sectionCaption}>PERSONAL</Text>
      </View>
      <View style={styles.nameCard}>
        <Text style={styles.fieldLabel}>Display name</Text>
        <Text style={styles.fieldHint}>Saved on this device, and to your account when you are signed in.</Text>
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
          icon="users-round"
          title="Friends & shared progress"
          subtitle="Use invite codes and see accepted friends’ profiles and finished lessons."
          onPress={onOpenFriends}
        />
        <View style={styles.divider} />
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
          Your display name and picture sync with your account when you sign in. Study materials sync only when you choose to enable cloud sync.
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
  avatar: { width: 54, height: 54, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.17)' },
  avatarImage: { width: 54, height: 54, borderRadius: 18 },
  profileCopy: { flex: 1, minWidth: 0 },
  profileEyebrow: { color: '#ddd2fb', fontSize: 8, lineHeight: 11, fontWeight: '800', letterSpacing: 1.1 },
  profileName: { color: '#fff', fontSize: 19, lineHeight: 24, fontWeight: '800', marginTop: 3 },
  profileMeta: { color: '#ded5f5', fontSize: 10, lineHeight: 14, marginTop: 2 },
  localBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.13)' },
  accountBadge: { backgroundColor: 'rgba(255,255,255,0.2)' },
  localDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#9be2bd' },
  localBadgeText: { color: '#fff', fontSize: 7, lineHeight: 10, fontWeight: '800', letterSpacing: 0.8 },
  sectionHeading: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginTop: 5 },
  sectionTitle: { color: '#2c1d40', fontSize: 17, lineHeight: 22, fontWeight: '800', letterSpacing: -0.3 },
  sectionCaption: { color: '#9789a6', fontSize: 8, lineHeight: 12, fontWeight: '800', letterSpacing: 0.9 },
  pictureCard: { padding: 14, borderWidth: 1, borderColor: '#eee8f3', borderRadius: 16, backgroundColor: '#fbfafc', gap: 11 },
  pictureCardIntro: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pictureCardIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#f0eafd' },
  pictureCardCopy: { flex: 1, minWidth: 0 },
  pictureCardTitle: { color: '#3a2d48', fontSize: 12, lineHeight: 16, fontWeight: '800' },
  pictureCardHint: { color: '#887d92', fontSize: 9, lineHeight: 14, marginTop: 3 },
  pictureActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  uploadPictureButton: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 13, borderRadius: 12, backgroundColor: palette.brand },
  uploadPictureButtonHovered: { backgroundColor: '#4d1dc2' },
  removePictureButton: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 12, borderWidth: 1, borderColor: '#eadce2', borderRadius: 12, backgroundColor: '#fff' },
  removePictureButtonHovered: { backgroundColor: '#fff5f7' },
  removePictureText: { color: '#8f3553', fontSize: 10, fontWeight: '800' },
  connectAccountButton: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 14, alignSelf: 'flex-start', borderRadius: 12, backgroundColor: palette.brand },
  connectAccountButtonHovered: { backgroundColor: '#4d1dc2' },
  connectAccountText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  accountStatus: { color: '#837791', fontSize: 10, lineHeight: 15 },
  picturePrivacy: { color: '#8b8196', fontSize: 9, lineHeight: 14 },
  pictureMessage: { color: '#5c4b73', fontSize: 9, lineHeight: 14, fontWeight: '700' },
  profileSyncMessage: { color: '#94734a', fontSize: 9, lineHeight: 14 },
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
