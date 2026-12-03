import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet } from 'react-native';
import {
  ThemedModal as Modal,
  ThemedPressable as Pressable,
  ThemedText as Text,
  ThemedView as View,
} from './ThemeRuntime';
import AppIcon from './AppIcon';

const INSTALL_PROMPT_DISMISSED_AT_KEY = 'studyprep.pwaInstallDismissedAt.v1';
const INSTALL_PROMPT_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;
const MOBILE_INSTALL_PROMPT_DELAY_MS = 900;

function hasRecentInstallPromptDismissal() {
  if (typeof window === 'undefined') return false;
  try {
    const dismissedAt = Number(window.localStorage.getItem(INSTALL_PROMPT_DISMISSED_AT_KEY));
    if (!Number.isFinite(dismissedAt) || dismissedAt <= 0) return false;
    if (Date.now() - dismissedAt < INSTALL_PROMPT_COOLDOWN_MS) return true;
    window.localStorage.removeItem(INSTALL_PROMPT_DISMISSED_AT_KEY);
  } catch {
    // Keep the install flow available when storage is restricted.
  }
  return false;
}

function rememberInstallPromptDismissal() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(INSTALL_PROMPT_DISMISSED_AT_KEY, String(Date.now()));
  } catch {
    // A storage failure should not prevent the user from closing the prompt.
  }
}

function isRunningStandalone() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    window.navigator.standalone === true
  );
}

function getMobilePlatform() {
  if (typeof window === 'undefined') return 'other';
  const userAgent = window.navigator.userAgent || '';
  const isAppleMobile =
    /iPhone|iPad|iPod/i.test(userAgent) ||
    (/Macintosh/i.test(userAgent) && window.navigator.maxTouchPoints > 1);
  if (isAppleMobile) return 'ios';
  if (/Android/i.test(userAgent)) return 'android';
  return 'other';
}

function getInstallInstructions(platform) {
  if (platform === 'ios') {
    return 'Open this page in Safari, tap the Share button, choose “Add to Home Screen,” then tap “Add.”';
  }
  if (platform === 'android') {
    return 'Open your browser menu, choose “Install app” or “Add to Home screen,” then confirm.';
  }
  return 'Use your browser’s Install option, or open its menu and choose “Add to Home Screen.”';
}

export default function PwaInstallControl({
  light = false,
  showButton = true,
  promptOnMobileOpen = false,
}) {
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installed, setInstalled] = useState(false);
  const [canShowButton, setCanShowButton] = useState(false);
  const [helpVisible, setHelpVisible] = useState(false);
  const [mobilePlatform, setMobilePlatform] = useState('other');

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    const hasManifest = Boolean(
      window.document?.querySelector('link[rel="manifest"]'),
    );
    const isLocalhost = ['localhost', '127.0.0.1', '[::1]'].includes(
      window.location.hostname,
    );
    if (!hasManifest || (!window.isSecureContext && !isLocalhost)) return undefined;

    const platform = getMobilePlatform();
    const standalone = isRunningStandalone();
    setMobilePlatform(platform);
    setInstalled(standalone);
    setCanShowButton(!standalone && platform !== 'other');

    let promptTimer;
    if (
      promptOnMobileOpen &&
      !standalone &&
      platform !== 'other' &&
      !hasRecentInstallPromptDismissal()
    ) {
      promptTimer = window.setTimeout(() => {
        if (!isRunningStandalone() && !hasRecentInstallPromptDismissal()) {
          setHelpVisible(true);
        }
      }, MOBILE_INSTALL_PROMPT_DELAY_MS);
    }

    const handleBeforeInstallPrompt = (event) => {
      event.preventDefault();
      setInstallPrompt(event);
      setCanShowButton(true);
    };
    const handleAppInstalled = () => {
      setInstallPrompt(null);
      setInstalled(true);
      setCanShowButton(false);
      setHelpVisible(false);
    };
    const displayMode = window.matchMedia?.('(display-mode: standalone)');
    const handleDisplayModeChange = () => {
      const isStandalone = isRunningStandalone();
      setInstalled(isStandalone);
      setCanShowButton(!isStandalone && platform !== 'other');
      if (isStandalone) setHelpVisible(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    if (displayMode?.addEventListener) {
      displayMode.addEventListener('change', handleDisplayModeChange);
    } else if (displayMode?.addListener) {
      displayMode.addListener(handleDisplayModeChange);
    }

    return () => {
      if (promptTimer) window.clearTimeout(promptTimer);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      if (displayMode?.removeEventListener) {
        displayMode.removeEventListener('change', handleDisplayModeChange);
      } else if (displayMode?.removeListener) {
        displayMode.removeListener(handleDisplayModeChange);
      }
    };
  }, [promptOnMobileOpen]);

  function dismissHelp() {
    setHelpVisible(false);
    rememberInstallPromptDismissal();
  }

  async function installOrShowHelp() {
    if (!installPrompt) {
      setHelpVisible(true);
      return;
    }

    const prompt = installPrompt;
    setInstallPrompt(null);
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      if (choice?.outcome === 'accepted') {
        setInstalled(true);
        setCanShowButton(false);
      } else {
        rememberInstallPromptDismissal();
      }
      setHelpVisible(false);
    } catch {
      setHelpVisible(true);
    }
  }

  if (Platform.OS !== 'web') return null;

  return (
    <>
      {showButton && canShowButton && !installed ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Install StudyPrep or add it to your home screen"
          accessibilityHint="Opens the browser install prompt or shows steps to add a home screen shortcut"
          onPress={installOrShowHelp}
          style={({ pressed, hovered, focused }) => [
            styles.installButton,
            light && styles.installButtonLight,
            hovered && styles.installButtonHovered,
            focused && styles.installButtonFocused,
            pressed && styles.installButtonPressed,
          ]}
        >
          <View style={[styles.installIcon, light && styles.installIconLight]}>
            <AppIcon name="plus" size={15} color="#5f39c9" />
          </View>
          <Text style={styles.installLabel}>Install</Text>
        </Pressable>
      ) : null}

      <Modal
        visible={helpVisible}
        transparent
        animationType="fade"
        onRequestClose={dismissHelp}
      >
        <View style={styles.modalBackdrop}>
          <View accessibilityViewIsModal style={styles.modalCard}>
            <Text style={styles.modalEyebrow}>STUDYPREP · MOBILE APP</Text>
            <Text accessibilityRole="header" style={styles.modalTitle}>
              {installPrompt ? 'Install StudyPrep?' : 'Add StudyPrep to your Home Screen'}
            </Text>
            <Text style={styles.modalBody}>
              {installPrompt
                ? 'Get quick access to StudyPrep with an app-like experience on your device.'
                : getInstallInstructions(mobilePlatform)}
            </Text>
            <Text style={styles.modalNote}>
              Once added, StudyPrep opens from its own icon. Its app shell can open offline after setup; cloud sync and dictionary lookups still need an internet connection.
            </Text>
            {installPrompt ? (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Install StudyPrep"
                  onPress={installOrShowHelp}
                  style={({ pressed, hovered, focused }) => [
                    styles.doneButton,
                    hovered && styles.installButtonHovered,
                    focused && styles.installButtonFocused,
                    pressed && styles.installButtonPressed,
                  ]}
                >
                  <Text style={styles.doneButtonText}>Install app</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={dismissHelp}
                  style={({ pressed, hovered, focused }) => [
                    styles.laterButton,
                    hovered && styles.installButtonHovered,
                    focused && styles.installButtonFocused,
                    pressed && styles.installButtonPressed,
                  ]}
                >
                  <Text style={styles.laterButtonText}>Maybe later</Text>
                </Pressable>
              </>
            ) : (
              <Pressable
                accessibilityRole="button"
                onPress={dismissHelp}
                style={({ pressed, hovered, focused }) => [
                  styles.doneButton,
                  hovered && styles.installButtonHovered,
                  focused && styles.installButtonFocused,
                  pressed && styles.installButtonPressed,
                ]}
              >
                <Text style={styles.doneButtonText}>Got it</Text>
              </Pressable>
            )}
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  installButton: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 12,
    borderRadius: 22,
    backgroundColor: '#f0eafb',
    borderWidth: 1,
    borderColor: '#e0d5f0',
  },
  installButtonLight: {
    backgroundColor: '#fff',
    borderColor: '#fff',
  },
  installButtonHovered: { opacity: 0.9 },
  installButtonFocused: {
    borderColor: '#a58bd2',
    shadowColor: '#5f39c9',
    shadowOpacity: 0.18,
    shadowRadius: 4,
    elevation: 2,
  },
  installButtonPressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
  installIcon: {
    width: 21,
    height: 21,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  installIconLight: { backgroundColor: '#f0eafb' },
  installLabel: { color: '#5420d0', fontSize: 12, fontWeight: '800' },
  modalBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: 'rgba(30, 18, 48, 0.56)',
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    padding: 24,
    borderRadius: 23,
    backgroundColor: '#fff',
    gap: 12,
  },
  modalEyebrow: {
    color: '#8f7cae',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.3,
  },
  modalTitle: {
    color: '#24143d',
    fontSize: 23,
    lineHeight: 28,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  modalBody: { color: '#514462', fontSize: 15, lineHeight: 23 },
  modalNote: {
    color: '#726680',
    fontSize: 12,
    lineHeight: 18,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#f6f2fb',
  },
  doneButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: '#5f39c9',
    marginTop: 3,
  },
  laterButton: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: '#f0eafb',
  },
  laterButtonText: { color: '#514462', fontSize: 14, fontWeight: '800' },
  doneButtonText: { color: '#fff', fontSize: 14, fontWeight: '800' },
});
