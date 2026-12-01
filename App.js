import React, { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import MyMaterials from './src/MyMaterials';
import ProfileSettings from './src/ProfileSettings';
import AppIcon from './src/AppIcon';
import useResponsiveLayout, { widthForColumns } from './src/responsive';
import PwaInstallControl from './src/PwaInstallControl';
import {
  BottomNavigation,
  DailyChallenge,
  HomeDashboard,
  ProgressDashboard,
} from './src/StudyDashboard';
import { interaction, palette, radii } from './src/designTokens';
import Vocabulary from './src/Vocabulary';
import FlipCard from './src/FlipCard';
import Entrance from './src/Entrance';
import useReducedMotion from './src/useReducedMotion';
import ElementaryMath from './src/ElementaryMath';
import WebHoverMotion from './src/WebHoverMotion';
import {
  SafeAreaView,
  ScrollView,
  View,
  Text,
  TextInput,
  Image,
  Pressable,
  StyleSheet,
  StatusBar,
  Animated,
  Easing,
} from 'react-native';

const sampleUnits = [
  {
    id: 'learning-how-to-learn',
    title: 'Learning how to learn',
    tag: 'THE ESSENTIALS',
    group: 'Study skills',
    color: '#6842c8',
    accent: '#a890f4',
    fact: 'Active recall means retrieving information from memory rather than simply rereading it.',
    question: 'Which method asks you to retrieve information from memory?',
    options: ['Active recall', 'Passive rereading', 'Highlighting'],
    answer: 0,
    summary:
      'Active recall and spaced repetition help make study sessions more effective. Test yourself, then revisit ideas over time.',
  },
  {
    id: 'building-better-habits',
    title: 'Building better habits',
    tag: 'STUDY ROUTINE',
    group: 'Study skills',
    color: '#995078',
    accent: '#efb6d4',
    fact: 'A consistent study routine makes it easier to practice regularly.',
    question: 'What can help you study more consistently?',
    options: ['A regular routine', 'Skipping practice', 'Studying only once'],
    answer: 0,
    summary:
      'Small, consistent study sessions can be easier to maintain than occasional long sessions.',
  },
  {
    id: 'focus-productivity',
    title: 'Focus & productivity',
    tag: 'STAY ON TRACK',
    group: 'Wellbeing',
    color: '#1f7180',
    accent: '#86c3c8',
    fact: 'Removing distractions can help you focus on the task in front of you.',
    question: 'Which can support focused study?',
    options: ['More notifications', 'Fewer distractions', 'Multitasking constantly'],
    answer: 1,
    summary: 'Choose a clear task, reduce distractions, and take breaks when needed.',
  },
  {
    id: 'remembering-more',
    title: 'Remembering more',
    tag: 'MEMORY TOOLS',
    group: 'Wellbeing',
    color: '#9a4e22',
    accent: '#f1ba94',
    fact: 'Spaced repetition means reviewing material at intervals over time.',
    question: 'What is spaced repetition?',
    options: ['Reviewing at intervals', 'Reading once', 'Avoiding practice'],
    answer: 0,
    summary: 'Reviewing ideas over time gives you repeated opportunities to recall them.',
  },
  {
    id: 'general-knowledge',
    title: 'General Knowledge',
    tag: 'GENERAL KNOWLEDGE',
    group: 'General knowledge',
    color: '#26717a',
    accent: '#a4d9d8',
    fact: 'Earth rotates once about every 24 hours and orbits the Sun once each year. The Moon is Earth’s natural satellite.',
    question: 'Which celestial body is Earth’s natural satellite?',
    options: ['The Moon', 'Mars', 'Venus'],
    answer: 0,
    summary:
      'General knowledge connects useful facts from science, geography, history, and everyday life. Learn facts in context, check them against reliable sources, and connect new ideas to what you already know. For example, Earth rotates about every 24 hours, orbits the Sun each year, and has one natural satellite: the Moon.',
  },
];

const unitFilters = [
  'All',
  'Study skills',
  'Wellbeing',
  'General knowledge',
  'Mathematics',
];
const MATERIALS_STORAGE_KEY = '@prepcrux/materials-v1';
const RECENT_LEARNING_STORAGE_KEY = '@studyprep/recent-learning-v1';
const DEFAULT_RECENT_UNIT_ID = 'general-knowledge';
const RECENT_ACTIVITY_SCREENS = ['flashcard', 'quiz', 'reviewer', 'summary'];

function parseHomeMaterials(raw) {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter(
          (material) =>
            material &&
            typeof material.id === 'string' &&
            typeof material.title === 'string' &&
            ['notes', 'quiz', 'flashcards'].includes(material.kind),
        )
      : [];
  } catch {
    return [];
  }
}

function parseRecentLearning(raw) {
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== 'object') return null;
    if (
      ['unit', 'lecture', 'activity'].includes(saved.type) &&
      typeof saved.unitId === 'string' &&
      sampleUnits.some((unit) => unit.id === saved.unitId)
    ) {
      if (saved.type === 'unit' || saved.type === 'lecture') {
        return { type: saved.type, unitId: saved.unitId };
      }
      if (RECENT_ACTIVITY_SCREENS.includes(saved.screen)) {
        return { type: 'activity', unitId: saved.unitId, screen: saved.screen };
      }
    }
    if (['math', 'vocabulary', 'daily'].includes(saved.type)) {
      return { type: saved.type };
    }
  } catch {
    return null;
  }
  return null;
}

function getRecentLearningCard(recentLearning) {
  const unitId =
    recentLearning?.type === 'unit' ||
    recentLearning?.type === 'lecture' ||
    recentLearning?.type === 'activity'
      ? recentLearning.unitId
      : null;
  const unitIndex = sampleUnits.findIndex((unit) => unit.id === unitId);
  if (unitIndex >= 0) {
    const unit = sampleUnits[unitIndex];
    const unitLabel = `Unit ${String(unitIndex + 1).padStart(2, '0')}`;
    if (recentLearning.type === 'activity') {
      const activityLabels = {
        flashcard: 'Flashcard',
        quiz: 'Quick quiz',
        reviewer: 'Reviewer',
        summary: 'Summary',
      };
      const activity = activityLabels[recentLearning.screen];
      return {
        eyebrow: 'CONTINUE LEARNING',
        title: unit.title,
        subtitle: `${unitLabel} · ${activity}`,
        action: `Continue ${activity.toLowerCase()}`,
      };
    }
    if (recentLearning.type === 'lecture') {
      return {
        eyebrow: 'CONTINUE LEARNING',
        title: unit.title,
        subtitle: `${unitLabel} · Lecture`,
        action: 'Continue lecture',
      };
    }
    return {
      eyebrow: 'CONTINUE LEARNING',
      title: unit.title,
      subtitle: `${unitLabel} · ${unit.group}`,
      action: 'Choose how to study',
    };
  }

  if (recentLearning?.type === 'math') {
    return {
      eyebrow: 'RECENTLY OPENED',
      title: 'Elementary Mathematics',
      subtitle: 'Grades 1–6 · Mathematics lessons',
      action: 'Continue mathematics',
    };
  }
  if (recentLearning?.type === 'vocabulary') {
    return {
      eyebrow: 'RECENTLY OPENED',
      title: 'Vocabulary',
      subtitle: 'Dictionary activities',
      action: 'Continue vocabulary',
    };
  }
  if (recentLearning?.type === 'daily') {
    return {
      eyebrow: 'RECENTLY OPENED',
      title: 'General Knowledge',
      subtitle: 'Sample challenge · 5 questions',
      action: 'Start challenge again',
    };
  }

  const fallbackIndex = sampleUnits.findIndex(
    (unit) => unit.id === DEFAULT_RECENT_UNIT_ID,
  );
  const fallback = sampleUnits[fallbackIndex];
  return {
    eyebrow: 'START LEARNING',
    title: fallback.title,
    subtitle: `Unit ${String(fallbackIndex + 1).padStart(2, '0')} · Starter lecture`,
    action: 'Open lecture',
  };
}

function getHomeMaterialType(material) {
  if (material.kind === 'quiz') return 'QUIZ';
  if (material.kind === 'flashcards') return 'FLASHCARDS';
  return (material.noteType || 'notes').toUpperCase();
}

function getHomeMaterialIcon(material) {
  if (material.kind === 'quiz') return 'list-checks';
  if (material.kind === 'flashcards') return 'layers';
  return 'file-text';
}

const unitActivities = [
  {
    icon: 'layers',
    title: 'Flashcard',
    description: 'Flip to reveal a key idea',
    screen: 'flashcard',
    backgroundColor: '#ece5fb',
    iconColor: '#5e38c7',
  },
  {
    icon: 'list-checks',
    title: 'Quick quiz',
    description: 'Put your knowledge to the test',
    screen: 'quiz',
    backgroundColor: '#f8e7ef',
    iconColor: '#97476c',
  },
  {
    icon: 'book-open-text',
    title: 'Reviewer',
    description: 'Get to know the essentials',
    screen: 'reviewer',
    backgroundColor: '#e0f1f1',
    iconColor: '#216e7a',
  },
  {
    icon: 'file-text',
    title: 'Summary',
    description: 'The big idea, in a nutshell',
    screen: 'summary',
    backgroundColor: '#faeadf',
    iconColor: '#9b4d1f',
  },
];

function Button({ label, onPress, secondary = false, style, iconRight }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed, hovered, focused }) => [
        styles.button,
        secondary && styles.buttonSecondary,
        style,
        hovered && styles.buttonHovered,
        focused && styles.buttonFocused,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.buttonContent}>
        <Text style={[
          styles.buttonText,
          secondary && styles.secondaryText,
          iconRight && styles.buttonTextWithIcon,
        ]}>
          {label}
        </Text>
        {iconRight ? <AppIcon name={iconRight} size={16} color="#5420d0" /> : null}
      </View>
    </Pressable>
  );
}
function Back({ onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Go back"
      onPress={onPress}
      hitSlop={4}
      style={({ pressed, hovered, focused }) => [
        styles.back,
        hovered && styles.backHovered,
        focused && styles.buttonFocused,
        pressed && styles.pressed,
      ]}
    >
      <AppIcon name="chevron-left" size={22} color="#fff" />
    </Pressable>
  );
}
function Brand({ light = false }) {
  return (
    <View style={styles.brand}>
      <Image
        source={require('./assets/icon.png')}
        style={styles.brandLogo}
        resizeMode="contain"
        accessibilityLabel="StudyPrep app logo"
      />
      <Text style={[styles.brandName, light && { color: '#fff' }]}>
        StudyPrep<Text style={{ color: light ? '#d7b7ff' : '#a670e7' }}>.</Text>
      </Text>
    </View>
  );
}

function WelcomeHero({ wide = false }) {
  const reduceMotion = useReducedMotion();
  const float = useRef(new Animated.Value(0)).current;
  const orbit = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    float.stopAnimation();
    orbit.stopAnimation();
    if (reduceMotion) {
      float.setValue(0);
      orbit.setValue(0);
      return undefined;
    }
    const floating = Animated.loop(
      Animated.sequence([
        Animated.timing(float, {
          toValue: 1,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(float, {
          toValue: 0,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    const rotating = Animated.loop(
      Animated.timing(orbit, {
        toValue: 1,
        duration: 18000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    floating.start();
    rotating.start();
    return () => {
      floating.stop();
      rotating.stop();
    };
  }, [float, orbit, reduceMotion]);

  const floatingTransform = {
    transform: [
      { translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }) },
      { rotate: float.interpolate({ inputRange: [0, 1], outputRange: ['9deg', '6deg'] }) },
    ],
  };
  return (
    <View
      style={[styles.heroArt, wide && styles.heroArtWide]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View
        style={[
          styles.orbitOne,
          {
            transform: [
              {
                rotate: orbit.interpolate({
                  inputRange: [0, 1],
                  outputRange: ['0deg', '360deg'],
                }),
              },
            ],
          },
        ]}
      />
      <View style={styles.orbitTwo} />
      <View style={styles.paperBack} />
      <Animated.View style={[styles.paper, floatingTransform]}>
        <View style={styles.paperHeader}>
          <View style={styles.paperCheck}>
            <AppIcon name="check" size={14} color="#6039c7" />
          </View>
          <View style={styles.paperHeaderLines}>
            <View style={styles.paperHeaderLine} />
            <View style={[styles.paperHeaderLine, styles.paperHeaderLineShort]} />
          </View>
        </View>
        <View style={styles.paperLine} />
        <View style={[styles.paperLine, { width: 48 }]} />
        <View style={[styles.paperLine, { width: 56 }]} />
      </Animated.View>
      <Animated.View
        style={[
          styles.heroMiniCard,
          styles.heroMiniCardLeft,
          {
            transform: [
              { translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, 5] }) },
              { rotate: '-9deg' },
            ],
          },
        ]}
      >
        <AppIcon name="list-checks" size={17} color="#5a35bd" />
      </Animated.View>
      <Animated.View
        style={[
          styles.heroMiniCard,
          styles.heroMiniCardRight,
          {
            transform: [
              { translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -5] }) },
              { rotate: '10deg' },
            ],
          },
        ]}
      >
        <AppIcon name="check" size={17} color="#5a35bd" />
      </Animated.View>
    </View>
  );
}

export default function App() {
  const layout = useResponsiveLayout();
  const [screen, setScreen] = useState('welcome');
  const [activeTab, setActiveTab] = useState('home');
  const [materialsPage, setMaterialsPage] = useState('list');
  const [materialsInitialPage, setMaterialsInitialPage] = useState('list');
  const [materialsReturnTo, setMaterialsReturnTo] = useState('home');
  const [learningReturnTo, setLearningReturnTo] = useState('home');
  const [libraryQuery, setLibraryQuery] = useState('');
  const [unitFilter, setUnitFilter] = useState('All');
  const [homeMaterials, setHomeMaterials] = useState([]);
  const [materialsLoading, setMaterialsLoading] = useState(true);
  const [recentLearning, setRecentLearning] = useState(null);
  const recentLearningLoaded = useRef(false);
  const [unitIndex, setUnitIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [selectedAnswer, setSelectedAnswer] = useState(null);
  const selectedUnit = sampleUnits[unitIndex];
  const allLibraryUnits = [
    ...sampleUnits.map((sampleUnit, position) => ({
      ...sampleUnit,
      unitPosition: position,
    })),
    {
      title: 'Elementary Mathematics',
      tag: 'GRADES 1–6',
      group: 'Mathematics',
      color: '#3e527d',
      unitPosition: sampleUnits.length,
      isMath: true,
    },
  ];
  const filteredLibraryUnits = allLibraryUnits.filter((unit) => {
    const matchesGroup = unitFilter === 'All' || unit.group === unitFilter;
    const searchText = `${unit.title} ${unit.tag} ${unit.group}`.toLowerCase();
    const matchesQuery = searchText.includes(libraryQuery.trim().toLowerCase());
    return matchesGroup && matchesQuery;
  });
  const recentLearningCard = getRecentLearningCard(recentLearning);

  useEffect(() => {
    if (!['home', 'library', 'progress'].includes(screen)) return undefined;
    let active = true;
    setMaterialsLoading(true);
    AsyncStorage.getItem(MATERIALS_STORAGE_KEY)
      .then((raw) => {
        if (active) {
          setHomeMaterials(parseHomeMaterials(raw));
          setMaterialsLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setHomeMaterials([]);
          setMaterialsLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [screen]);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(RECENT_LEARNING_STORAGE_KEY)
      .then((raw) => {
        if (active && !recentLearningLoaded.current) {
          setRecentLearning(parseRecentLearning(raw));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) recentLearningLoaded.current = true;
      });
    return () => {
      active = false;
    };
  }, []);

  function rememberRecentLearning(record) {
    if (!record) return;
    recentLearningLoaded.current = true;
    setRecentLearning(record);
    AsyncStorage.setItem(
      RECENT_LEARNING_STORAGE_KEY,
      JSON.stringify(record),
    ).catch(() => {});
  }

  function openMaterials(returnScreen = screen, initialPage = 'list') {
    const returnTab =
      returnScreen === 'library'
        ? 'learn'
        : returnScreen === 'progress'
          ? 'progress'
          : 'home';
    setMaterialsReturnTo(returnTab);
    setMaterialsPage(initialPage);
    setMaterialsInitialPage(initialPage);
    setActiveTab('create');
    setScreen('materials');
  }
  function navigateTab(tab) {
    if (tab === 'create') {
      const returnTab =
        screen === 'library'
          ? 'learn'
          : screen === 'progress'
            ? 'progress'
            : screen === 'materials'
              ? materialsReturnTo
              : 'home';
      setMaterialsReturnTo(returnTab);
      setMaterialsPage('list');
      setMaterialsInitialPage('list');
      setActiveTab('create');
      setScreen('materials');
      return;
    }
    setActiveTab(tab);
    setScreen(tab === 'learn' ? 'library' : tab);
  }
  function leaveMaterials() {
    setActiveTab(materialsReturnTo);
    setScreen(materialsReturnTo === 'learn' ? 'library' : materialsReturnTo);
  }
  const showBottomNavigation =
    ['home', 'library', 'progress'].includes(screen) ||
    (screen === 'materials' && materialsPage === 'list');

  function openLearningScreen(screenName) {
    const returnScreen = screen === 'library' ? 'library' : 'home';
    setLearningReturnTo(returnScreen);
    setActiveTab(returnScreen === 'library' ? 'learn' : 'home');
    if (screenName === 'math' || screenName === 'vocabulary') {
      rememberRecentLearning({ type: screenName });
    }
    setScreen(screenName);
  }
  function leaveLearningScreen() {
    setActiveTab(learningReturnTo === 'library' ? 'learn' : 'home');
    setScreen(learningReturnTo);
  }
  function openUnit(unitPosition) {
    const unit = sampleUnits[unitPosition];
    setLearningReturnTo(screen === 'library' ? 'library' : 'home');
    setActiveTab(screen === 'library' ? 'learn' : 'home');
    setUnitIndex(unitPosition);
    setFlipped(false);
    setSelectedAnswer(null);
    if (unit) rememberRecentLearning({ type: 'unit', unitId: unit.id });
    setScreen('unit');
  }
  function openActivity(screenName) {
    setFlipped(false);
    setSelectedAnswer(null);
    if (RECENT_ACTIVITY_SCREENS.includes(screenName)) {
      rememberRecentLearning({
        type: 'activity',
        unitId: selectedUnit.id,
        screen: screenName,
      });
    }
    setScreen(screenName);
  }
  function openLecture(unitId) {
    const position = sampleUnits.findIndex((unit) => unit.id === unitId);
    if (position < 0) return;
    const returnScreen = screen === 'library' ? 'library' : 'home';
    setLearningReturnTo(returnScreen);
    setActiveTab(returnScreen === 'library' ? 'learn' : 'home');
    setUnitIndex(position);
    setFlipped(false);
    setSelectedAnswer(null);
    rememberRecentLearning({ type: 'lecture', unitId });
    setScreen('summary');
  }
  function openDailyChallenge() {
    rememberRecentLearning({ type: 'daily' });
    setScreen('daily');
  }
  function resumeRecentLearning() {
    if (recentLearning?.type === 'lecture') {
      openLecture(recentLearning.unitId);
      return;
    }
    if (recentLearning?.type === 'unit') {
      const position = sampleUnits.findIndex(
        (unit) => unit.id === recentLearning.unitId,
      );
      const fallbackPosition = sampleUnits.findIndex(
        (unit) => unit.id === DEFAULT_RECENT_UNIT_ID,
      );
      openUnit(position >= 0 ? position : fallbackPosition);
      return;
    }
    if (recentLearning?.type === 'activity') {
      const position = sampleUnits.findIndex((unit) => unit.id === recentLearning.unitId);
      if (position >= 0) {
        setLearningReturnTo('home');
        setActiveTab('home');
        setUnitIndex(position);
        setFlipped(false);
        setSelectedAnswer(null);
        setScreen(recentLearning.screen);
        return;
      }
    }
    if (recentLearning?.type === 'math' || recentLearning?.type === 'vocabulary') {
      openLearningScreen(recentLearning.type);
      return;
    }
    if (recentLearning?.type === 'daily') {
      openDailyChallenge();
      return;
    }
    openLecture(DEFAULT_RECENT_UNIT_ID);
  }
  return (
    <SafeAreaView style={[styles.safe, screen === 'welcome' && styles.safeWelcome]}>
      <WebHoverMotion />
      <StatusBar
        barStyle={screen === 'welcome' || screen === 'unit' || screen === 'daily' ? 'light-content' : 'dark-content'}
        backgroundColor={screen === 'welcome' ? '#5934c8' : '#eeeaf5'}
      />
      <View
        style={[
          styles.app,
          layout.width >= 600 && styles.appWide,
          { maxWidth: layout.appMaxWidth },
        ]}
      >
        <Entrance key={screen} fill>
          {screen === 'math' ? (
            <ElementaryMath onExit={leaveLearningScreen} />
          ) : screen === 'vocabulary' ? (
            <Vocabulary onExit={leaveLearningScreen} />
          ) : screen === 'materials' ? (
            <MyMaterials
              initialPage={materialsInitialPage}
              onExit={leaveMaterials}
              onPageChange={setMaterialsPage}
              bottomNavVisible={materialsPage === 'list'}
            />
          ) : screen === 'profile' ? (
            <ProfileSettings
              onBack={() => setScreen('home')}
              onOpenMaterials={() => openMaterials('home')}
              onOpenCloudSettings={() => openMaterials('home', 'account')}
            />
          ) : screen === 'home' ? (
            <HomeDashboard
              onContinue={resumeRecentLearning}
              continueEyebrow={recentLearningCard.eyebrow}
              continueTitle={recentLearningCard.title}
              continueSubtitle={recentLearningCard.subtitle}
              continueAction={recentLearningCard.action}
              onDaily={openDailyChallenge}
              onVocabulary={() => openLearningScreen('vocabulary')}
              onMath={() => openLearningScreen('math')}
              onLearn={() => navigateTab('learn')}
              onProfile={() => setScreen('profile')}
            />
          ) : screen === 'daily' ? (
            <DailyChallenge
              onBack={() => {
                setActiveTab('home');
                setScreen('home');
              }}
            />
          ) : screen === 'progress' ? (
            <ProgressDashboard
              savedCount={materialsLoading ? null : homeMaterials.length}
              onLearn={() => navigateTab('learn')}
              onMaterials={() => openMaterials('progress')}
            />
          ) : screen === 'welcome' ? (
            <ScrollView style={styles.welcomeScroll} contentContainerStyle={styles.welcomeFrame}>
              <View style={[styles.welcome, { paddingHorizontal: layout.pagePadding }]}>
                <View
                  style={styles.welcomeAccent}
                  pointerEvents="none"
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                />
                <View style={styles.welcomeTop}>
                  <Brand light />
                  <PwaInstallControl light />
                </View>
                <View style={[styles.welcomeMain, layout.splitLayout && styles.welcomeMainWide]}>
                  <WelcomeHero wide={layout.splitLayout} />
                  <View
                    style={[styles.welcomeCopy, layout.splitLayout && styles.welcomeCopyWide]}
                  >
                    <Text
                      style={[
                        styles.heroTitle,
                        layout.compact && styles.heroTitleCompact,
                        layout.splitLayout && styles.heroTitleWide,
                      ]}
                    >
                      Study smarter.{'\n'}Remember <Text style={styles.lavender}>more.</Text>
                    </Text>
                    <Text style={styles.heroDescription}>
                      Turn anything you&apos;re learning into focused practice that actually sticks.
                    </Text>
                  </View>
                </View>
                <View style={styles.welcomeBottom}>
                  <Button
                    label="Start learning"
                    iconRight="arrow-right"
                    onPress={() => {
                      setActiveTab('home');
                      setScreen('home');
                    }}
                    style={styles.whiteButton}
                  />
                </View>
              </View>
            </ScrollView>
          ) : screen === 'library' ? (
            <ScrollView
              contentContainerStyle={[
                styles.page,
                {
                  paddingHorizontal: layout.pagePadding,
                  paddingTop: 24,
                  paddingBottom: 124,
                  maxWidth: layout.contentMaxWidth,
                },
              ]}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.libraryHeader}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.eyebrow}>YOUR LEARNING LIBRARY</Text>
                  <Text style={[styles.pageTitle, styles.learnTitle]}>Learn</Text>
                </View>
                <PwaInstallControl />
              </View>
              <View style={styles.libraryTitleRow}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.libraryIntroTitle}>Find your next topic</Text>
                  <Text style={styles.subtitle}>
                    Search lessons, skills, and practice units.
                  </Text>
                </View>
                <View style={styles.progressRing}>
                  <Text style={styles.progressRingNumber}>{allLibraryUnits.length}</Text>
                  <Text style={styles.progressRingLabel}>UNITS</Text>
                </View>
              </View>
              <View style={styles.searchBox}>
                <View style={styles.searchIconWrap}>
                  <AppIcon name="search" size={18} color="#8a7d97" />
                </View>
                <TextInput
                  accessibilityLabel="Search your learning library"
                  value={libraryQuery}
                  onChangeText={setLibraryQuery}
                  placeholder="Search your library"
                  placeholderTextColor="#9a8ea5"
                  returnKeyType="search"
                  style={styles.searchInput}
                />
                {libraryQuery ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear search"
                    onPress={() => setLibraryQuery('')}
                    style={styles.clearSearch}
                  >
                    <AppIcon name="x" size={16} color="#8e8298" />
                  </Pressable>
                ) : null}
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filterRow}
              >
                {unitFilters.map((filter) => (
                  <Pressable
                    key={filter}
                    accessibilityRole="button"
                    accessibilityState={{ selected: unitFilter === filter }}
                    onPress={() => setUnitFilter(filter)}
                    style={({ pressed, hovered, focused }) => [
                      styles.filterChip,
                      unitFilter === filter && styles.filterChipActive,
                      hovered && styles.filterChipHovered,
                      focused && interaction.focus,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        unitFilter === filter && styles.filterChipTextActive,
                      ]}
                    >
                      {filter}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
              <View
                style={[
                  styles.libraryColumns,
                  layout.splitLayout && styles.libraryColumnsWide,
                ]}
              >
                <View
                  style={[
                    styles.libraryQuick,
                    layout.splitLayout && styles.libraryQuickWide,
                  ]}
                >
                  <View
                    style={[
                      styles.featureGrid,
                      layout.compact && styles.featureGridCompact,
                    ]}
                  >
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Create and study your materials"
                      onPress={() => openMaterials('library')}
                      style={({ pressed, hovered, focused }) => [
                        styles.featureCard,
                        layout.compact && styles.featureCardCompact,
                        hovered && interaction.hovered,
                        focused && interaction.focus,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View style={[styles.featureIcon, { backgroundColor: '#ece5fb' }]}>
                        <AppIcon name="plus" size={23} color="#5f39c9" />
                      </View>
                      <Text style={styles.featureTitle}>Your materials</Text>
                      <Text style={styles.featureDescription}>
                        {homeMaterials.length
                          ? `${homeMaterials.length} saved on this device`
                          : 'Create your first set'}
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Vocabulary, daily word and quiz"
                      onPress={() => openLearningScreen('vocabulary')}
                      style={({ pressed, hovered, focused }) => [
                        styles.featureCard,
                        layout.compact && styles.featureCardCompact,
                        hovered && interaction.hovered,
                        focused && interaction.focus,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View style={[styles.featureIcon, { backgroundColor: '#f8e7ef' }]}>
                        <AppIcon name="book-open-text" size={22} color="#98466e" />
                      </View>
                      <Text style={styles.featureTitle}>Vocabulary</Text>
                      <Text style={styles.featureDescription}>Daily word &amp; quiz</Text>
                    </Pressable>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Explore elementary mathematics"
                    onPress={() => openLearningScreen('math')}
                    style={({ pressed, hovered, focused }) => [
                      styles.featuredPath,
                      hovered && interaction.hovered,
                      focused && interaction.focus,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.featuredPathCopy}>
                      <Text style={styles.featuredPathEyebrow}>FEATURED LEARNING PATH</Text>
                      <Text style={styles.featuredPathTitle}>Build your math confidence</Text>
                      <Text style={styles.featuredPathDetail}>Grades 1–6 · Guided practice</Text>
                    </View>
                    <Text style={styles.featuredPathArt} pointerEvents="none" accessibilityElementsHidden>π</Text>
                    <View style={styles.featuredPathArrow}>
                      <AppIcon name="arrow-up-right" size={16} color="#fff" />
                    </View>
                  </Pressable>
                </View>
                <View
                  style={[
                    styles.libraryUnits,
                    layout.splitLayout && styles.libraryUnitsWide,
                  ]}
                >
                  <View style={styles.sectionHeading}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.sectionTitle}>Explore your units</Text>
                      <Text style={styles.libraryLead}>Sample lessons and your saved materials.</Text>
                    </View>
                    <Text style={styles.count}>
                      {unitFilter === 'All'
                        ? `${filteredLibraryUnits.length} UNITS`
                        : `${filteredLibraryUnits.length} RESULTS`}
                    </Text>
                  </View>
                  {homeMaterials.length > 0 ? (
                    <View style={styles.homeMaterials}>
                      <View style={styles.homeMaterialsHeading}>
                        <Text style={styles.homeMaterialsTitle}>Your saved materials</Text>
                        <Text style={styles.count}>{homeMaterials.length} SAVED</Text>
                      </View>
                      {homeMaterials.slice(0, 3).map((material) => (
                        <Pressable
                          key={material.id}
                          accessibilityRole="button"
                          accessibilityLabel={`View ${material.title} in Your materials`}
                          onPress={() => openMaterials('library')}
                          style={({ pressed, hovered, focused }) => [
                            styles.homeMaterialCard,
                            hovered && interaction.hovered,
                            focused && styles.unitCardFocused,
                            pressed && styles.pressed,
                          ]}
                        >
                          <View style={styles.homeMaterialIcon}>
                            <AppIcon name={getHomeMaterialIcon(material)} size={18} color="#5f39c9" />
                          </View>
                          <View style={styles.homeMaterialCopy}>
                            <Text numberOfLines={2} style={styles.homeMaterialTitle}>
                              {material.title}
                            </Text>
                            <Text style={styles.homeMaterialType}>
                              {getHomeMaterialType(material)}
                            </Text>
                          </View>
                          <AppIcon name="arrow-up-right" size={16} color="#846ba8" />
                        </Pressable>
                      ))}
                      {homeMaterials.length > 3 ? (
                        <Button
                          secondary
                          label={`View all ${homeMaterials.length} materials`}
                          onPress={() => openMaterials('library')}
                          style={styles.homeMaterialsMore}
                        />
                      ) : null}
                    </View>
                  ) : null}
                  <View style={styles.unitGrid}>
                    {filteredLibraryUnits.map((unit) => (
                      <Pressable
                        key={unit.title}
                        accessibilityRole="button"
                        accessibilityLabel={`Open unit ${unit.unitPosition + 1}: ${unit.title}`}
                        onPress={() =>
                          unit.isMath ? openLearningScreen('math') : openUnit(unit.unitPosition)
                        }
                        style={({ pressed, hovered, focused }) => [
                          styles.unitCard,
                          {
                            backgroundColor: unit.color,
                            width: layout.twoColumn ? widthForColumns(2) : '100%',
                          },
                          hovered && interaction.hovered,
                          focused && styles.unitCardFocused,
                          pressed && styles.pressed,
                        ]}
                      >
                        <View
                          pointerEvents="none"
                          style={[styles.unitCardOrbit, { borderColor: unit.accent || '#afbedf' }]}
                        />
                        <Text style={[styles.unitNumber, { color: unit.accent || '#bdc9e3' }]}>
                          {String(unit.unitPosition + 1).padStart(2, '0')}
                        </Text>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={[styles.unitTag, { color: unit.accent || '#bdc9e3' }]}>
                            {unit.tag}
                          </Text>
                          <Text style={styles.unitTitle}>{unit.title}</Text>
                        </View>
                        <View style={[styles.arrowCircle, { borderColor: unit.accent || '#afbedf' }]}>
                          <AppIcon name="arrow-up-right" size={16} color="#fff" />
                        </View>
                      </Pressable>
                    ))}
                    {filteredLibraryUnits.length === 0 ? (
                      <View style={styles.noResults}>
                        <AppIcon name="search" size={24} color="#907fa1" />
                        <Text style={styles.noResultsTitle}>No lessons found</Text>
                        <Text style={styles.noResultsText}>Try another search or category.</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </View>
            </ScrollView>
          ) : (
            <>
              <View
                style={[
                  styles.unitHeader,
                  {
                    backgroundColor: selectedUnit.color,
                    maxWidth: layout.appMaxWidth,
                    paddingHorizontal: layout.pagePadding,
                  },
                ]}
              >
                <View style={styles.unitNav}>
                  <Back
                    onPress={() => {
                      if (screen === 'unit') {
                        setActiveTab(learningReturnTo === 'library' ? 'learn' : 'home');
                        setScreen(learningReturnTo);
                      } else {
                        setScreen('unit');
                      }
                    }}
                  />
                  <Text style={styles.navLabel}>
                    {screen === 'unit' ? 'YOUR STUDY UNIT' : 'BACK TO UNIT'}
                  </Text>
                </View>
                <Text style={styles.headerEyebrow}>
                  UNIT {String(unitIndex + 1).padStart(2, '0')} / {selectedUnit.tag}
                </Text>
                <Text style={styles.headerTitle}>{selectedUnit.title}</Text>
                <View style={styles.headerDecor} />
              </View>
              <ScrollView
                contentContainerStyle={[
                  styles.detailBody,
                  {
                    maxWidth: layout.splitLayout ? 880 : layout.contentMaxWidth,
                    paddingHorizontal: layout.pagePadding,
                  },
                ]}
              >
                {screen === 'unit' ? (
                  <>
                    <Text style={styles.sectionTitle}>Choose how to study</Text>
                    <View
                      style={[
                        styles.activityList,
                        layout.twoColumn && styles.activityListWide,
                        { marginTop: 20 },
                      ]}
                    >
                      {unitActivities.map((activity) => (
                        <Pressable
                          key={activity.screen}
                          accessibilityRole="button"
                          accessibilityLabel={activity.title}
                          onPress={() => openActivity(activity.screen)}
                          style={({ pressed, hovered, focused }) => [
                            styles.activity,
                            layout.twoColumn && { width: widthForColumns(2) },
                            hovered && interaction.hovered,
                            focused && interaction.focus,
                            pressed && styles.pressed,
                          ]}
                        >
                          <View
                            style={[
                              styles.activityIcon,
                              { backgroundColor: activity.backgroundColor },
                            ]}
                          >
                            <AppIcon name={activity.icon} size={21} color={activity.iconColor} />
                          </View>
                          <View style={styles.activityText}>
                            <Text style={styles.activityTitle}>{activity.title}</Text>
                            <Text style={styles.activityDescription}>{activity.description}</Text>
                          </View>
                          <AppIcon name="arrow-right" size={16} color="#846ba8" />
                        </Pressable>
                      ))}
                    </View>
                  </>
                ) : screen === 'flashcard' ? (
                  <>
                    <Text style={styles.eyebrow}>FLASHCARD / 01 OF 01</Text>
                    <Text style={styles.sectionTitle}>Let's remember this.</Text>
                    <View style={{ height: 20 }} />
                    <FlipCard
                      flipped={flipped}
                      onFlip={() => setFlipped((value) => !value)}
                      front={`What's one key idea from ${selectedUnit.title.toLowerCase()}?`}
                      back={selectedUnit.fact}
                      frontLabel="QUICK QUESTION"
                      backLabel="THE IDEA"
                      cardStyle={styles.flashcard}
                      labelStyle={styles.flashLabel}
                      textStyle={styles.flashText}
                      hintStyle={styles.flashHint}
                    />
                  </>
                ) : screen === 'quiz' ? (
                  <>
                    <Text style={styles.eyebrow}>QUICK QUIZ / 01 OF 01</Text>
                    <Text style={styles.sectionTitle}>Give it a try.</Text>
                    <Text style={styles.question}>{selectedUnit.question}</Text>
                    {selectedUnit.options.map((option, optionIndex) => (
                      <Pressable
                        key={option}
                        accessibilityRole="button"
                        accessibilityState={{ selected: selectedAnswer === optionIndex }}
                        onPress={() => setSelectedAnswer(optionIndex)}
                        style={({ pressed, hovered, focused }) => [
                          styles.option,
                          selectedAnswer === optionIndex && styles.optionSelected,
                          hovered && styles.controlHovered,
                          focused && interaction.focus,
                          pressed && interaction.pressed,
                        ]}
                      >
                        <Text
                          style={[
                            styles.optionText,
                            selectedAnswer === optionIndex && styles.optionSelectedText,
                          ]}
                        >
                          {String.fromCharCode(65 + optionIndex)}. {option}
                        </Text>
                      </Pressable>
                    ))}
                    {selectedAnswer !== null && (
                      <Entrance>
                        <Text accessibilityLiveRegion="polite" style={styles.feedback}>
                          {selectedAnswer === selectedUnit.answer
                            ? 'That’s right! Nice work.'
                            : 'Not quite. Try another answer.'}
                        </Text>
                      </Entrance>
                    )}
                  </>
                ) : (
                  <>
                    <Text style={styles.eyebrow}>
                      {screen === 'reviewer' ? 'REVIEWER' : 'THE SHORT VERSION'}
                    </Text>
                    <Text style={styles.sectionTitle}>
                      {screen === 'reviewer' ? 'The essentials.' : 'In a nutshell.'}
                    </Text>
                    <View style={styles.readingCard}>
                      <Text style={styles.readingLabel}>{selectedUnit.tag}</Text>
                      <Text style={styles.readingText}>
                        {screen === 'reviewer' ? selectedUnit.fact : selectedUnit.summary}
                      </Text>
                    </View>
                  </>
                )}
              </ScrollView>
            </>
          )}
        </Entrance>
        {showBottomNavigation ? (
          <BottomNavigation active={activeTab} onNavigate={navigateTab} />
        ) : null}
      </View>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#eeeaf5' },
  safeWelcome: { backgroundColor: '#5934c8' },
  app: {
    flex: 1,
    width: '100%',
    alignSelf: 'center',
    backgroundColor: '#fff',
    overflow: 'hidden',
  },
  appWide: {
    marginVertical: 16,
    borderWidth: 1,
    borderColor: 'rgba(62,43,88,0.1)',
    borderRadius: 30,
    shadowColor: '#372254',
    shadowOpacity: 0.14,
    shadowRadius: 28,
    elevation: 5,
  },
  welcomeScroll: { flex: 1, backgroundColor: '#5934c8' },
  welcomeFrame: { flexGrow: 1, width: '100%' },
  welcome: {
    flexGrow: 1,
    width: '100%',
    minHeight: 525,
    alignSelf: 'center',
    backgroundColor: '#5934c8',
    paddingHorizontal: 24,
    paddingTop: 22,
    paddingBottom: 30,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  welcomeMain: { flex: 1, justifyContent: 'space-evenly', gap: 22 },
  welcomeMainWide: { flexDirection: 'row', alignItems: 'center', gap: 52, paddingVertical: 48 },
  welcomeCopyWide: { flex: 1, maxWidth: 540 },
  heroArtWide: { width: '42%', height: 330 },
  heroTitleCompact: { fontSize: 30, lineHeight: 35, letterSpacing: -1.1 },
  heroTitleWide: { fontSize: 48, lineHeight: 54, letterSpacing: -2 },
  welcomeAccent: {
    position: 'absolute',
    width: 290,
    height: 290,
    borderRadius: 145,
    backgroundColor: '#6545d1',
    right: -98,
    bottom: -142,
  },
  welcomeTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandLogo: { width: 36, height: 36, borderRadius: 10 },
  brandName: { fontSize: 20, fontWeight: '800', letterSpacing: -1, color: '#23133f' },
  heroArt: { height: 210, alignItems: 'center', justifyContent: 'center' },
  orbitOne: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 95,
    borderWidth: 1,
    borderColor: '#8163dc',
    borderTopColor: 'rgba(255,255,255,0.72)',
  },
  orbitTwo: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: '#6745d3',
  },
  paperBack: {
    position: 'absolute',
    width: 100,
    height: 130,
    borderRadius: 16,
    backgroundColor: '#b69bed',
    transform: [{ rotate: '-17deg' }, { translateX: -14 }],
  },
  paper: {
    width: 104,
    height: 135,
    borderRadius: 16,
    backgroundColor: '#fff',
    padding: 19,
    transform: [{ rotate: '9deg' }],
    justifyContent: 'center',
    gap: 8,
  },
  paperHeader: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 7 },
  paperCheck: {
    width: 25,
    height: 25,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: '#ece5fb',
  },
  paperHeaderLines: { gap: 4 },
  paperHeaderLine: { width: 32, height: 4, borderRadius: 3, backgroundColor: '#d8cde9' },
  paperHeaderLineShort: { width: 21 },
  paperLine: { height: 4, width: 66, borderRadius: 4, backgroundColor: '#e7def4' },
  heroMiniCard: {
    position: 'absolute',
    width: 43,
    height: 43,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.96)',
    shadowColor: '#24104f',
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 5,
  },
  heroMiniCardLeft: { left: 26, bottom: 22 },
  heroMiniCardRight: { right: 22, top: 24 },
  welcomeCopy: { gap: 15 },
  heroTitle: {
    fontSize: 35,
    lineHeight: 39,
    fontWeight: '800',
    letterSpacing: -1.5,
    color: '#fff',
  },
  lavender: { color: '#d9b9ff' },
  heroDescription: { fontSize: 13, lineHeight: 20, color: '#e5dcff', maxWidth: 300 },
  welcomeBottom: { gap: 17 },
  button: {
    backgroundColor: palette.brand,
    minHeight: 56,
    borderRadius: radii.panel,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  whiteButton: { backgroundColor: '#fff', minHeight: 48, borderRadius: radii.control },
  buttonContent: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  buttonTextWithIcon: { flex: 1, flexShrink: 1 },
  buttonText: { fontWeight: '800', fontSize: 14, color: '#5420d0', textAlign: 'center' },
  buttonSecondary: { backgroundColor: palette.brandSoft },
  secondaryText: { color: '#5420d0' },
  buttonFocused: { borderColor: palette.focus, shadowColor: palette.focus, shadowOpacity: 0.22, shadowRadius: 4, elevation: 2 },
  buttonHovered: { transform: [{ translateY: -1 }], shadowColor: palette.brand, shadowOpacity: 0.18, shadowRadius: 4, elevation: 2 },
  controlHovered: interaction.hovered,
  pressed: interaction.pressed,
  page: { paddingHorizontal: 26, paddingTop: 26, paddingBottom: 30, width: '100%', alignSelf: 'center' },
  libraryColumns: { width: '100%', gap: 26 },
  libraryColumnsWide: { flexDirection: 'row', alignItems: 'flex-start', gap: 34 },
  libraryQuick: { minWidth: 0 },
  libraryQuickWide: { flex: 0.9 },
  homeMaterials: { marginTop: 0, marginBottom: 12 },
  homeMaterialsHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 12,
  },
  homeMaterialsTitle: {
    flex: 1,
    minWidth: 0,
    fontSize: 18,
    lineHeight: 23,
    fontWeight: '800',
    letterSpacing: -0.4,
    color: '#24143d',
  },
  homeMaterialCard: {
    minHeight: 66,
    minWidth: 0,
    borderWidth: 1,
    borderColor: '#eee9f3',
    borderRadius: 14,
    backgroundColor: '#faf9fc',
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  homeMaterialIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#eee5fd',
    alignItems: 'center',
    justifyContent: 'center',
  },
  homeMaterialCopy: { flex: 1, minWidth: 0 },
  homeMaterialTitle: {
    color: '#302442',
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '800',
  },
  homeMaterialType: {
    color: '#806da0',
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginTop: 3,
  },
  homeMaterialsMore: { minHeight: 44, marginTop: 2 },
  libraryUnits: { minWidth: 0 },
  libraryUnitsWide: { flex: 1.4 },
  unitGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  libraryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 18,
  },
  learnTitle: { fontSize: 30, lineHeight: 36, letterSpacing: -1.1 },
  libraryTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 17,
  },
  libraryIntroTitle: { color: '#251a36', fontSize: 18, lineHeight: 23, fontWeight: '800', letterSpacing: -0.5 },
  progressRing: {
    width: 58,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 5,
    borderColor: '#eee8f7',
    borderTopColor: '#6b45d4',
    borderRadius: 29,
    transform: [{ rotate: '12deg' }],
  },
  progressRingNumber: { color: '#5d38c7', fontSize: 14, lineHeight: 17, fontWeight: '800', transform: [{ rotate: '-12deg' }] },
  progressRingLabel: { color: '#8f829f', fontSize: 6, fontWeight: '800', transform: [{ rotate: '-12deg' }] },
  searchBox: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 9,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: '#e6dfea',
    borderRadius: 14,
    backgroundColor: '#faf9fb',
  },
  searchIconWrap: { marginRight: 7 },
  searchInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    paddingHorizontal: 3,
    paddingVertical: 0,
    borderWidth: 0,
    backgroundColor: 'transparent',
    color: '#32263e',
    fontSize: 13,
  },
  clearSearch: { width: 30, height: 34, alignItems: 'center', justifyContent: 'center' },
  filterRow: { flexDirection: 'row', gap: 7, paddingVertical: 2, paddingBottom: 13 },
  filterChip: {
    minHeight: 33,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#e7e0ec',
    borderRadius: 18,
    backgroundColor: '#fff',
  },
  filterChipActive: { borderColor: '#5f3bc5', backgroundColor: '#5f3bc5' },
  filterChipHovered: { backgroundColor: '#f7f3fb' },
  filterChipText: { color: '#776b82', fontSize: 9, fontWeight: '700' },
  filterChipTextActive: { color: '#fff' },
  featuredPath: {
    position: 'relative',
    minHeight: 125,
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    padding: 18,
    overflow: 'hidden',
    borderRadius: 19,
    backgroundColor: '#3e527d',
  },
  featuredPathCopy: { flex: 1, minWidth: 0, zIndex: 2, paddingRight: 32 },
  featuredPathEyebrow: { color: '#bdc9e3', fontSize: 8, lineHeight: 11, fontWeight: '800', letterSpacing: 0.9 },
  featuredPathTitle: { color: '#fff', fontSize: 16, lineHeight: 21, fontWeight: '800', marginTop: 6 },
  featuredPathDetail: { color: '#cbd4e7', fontSize: 8, lineHeight: 12, marginTop: 6 },
  featuredPathArt: { position: 'absolute', right: 32, top: 2, color: 'rgba(255,255,255,0.12)', fontSize: 78, fontWeight: '800' },
  featuredPathArrow: { position: 'absolute', right: 13, bottom: 13, width: 31, height: 31, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', borderRadius: 16 },
  libraryLead: { color: '#8b8094', fontSize: 9, lineHeight: 14, marginTop: 4 },
  noResults: { width: '100%', alignItems: 'center', justifyContent: 'center', padding: 25, borderWidth: 1, borderStyle: 'dashed', borderColor: '#ded5e7', borderRadius: 17 },
  noResultsTitle: { color: '#41334d', fontSize: 12, fontWeight: '800', marginTop: 8 },
  noResultsText: { color: '#8d8198', fontSize: 9, marginTop: 4 },
  eyebrow: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.5,
    color: '#8f7cae',
    marginBottom: 9,
  },
  pageTitle: {
    fontSize: 35,
    lineHeight: 41,
    letterSpacing: -1.5,
    fontWeight: '800',
    color: '#24143d',
  },
  subtitle: { fontSize: 14, color: palette.textMuted, marginTop: 11 },
  featureGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 0 },
  featureGridCompact: { flexDirection: 'column' },
  featureCardCompact: { flex: 0, width: '100%' },
  featureCard: {
    flex: 1,
    minWidth: 0,
    minHeight: 122,
    borderWidth: 1,
    borderColor: '#eee9f3',
    borderRadius: 17,
    backgroundColor: '#faf9fc',
    padding: 14,
    alignItems: 'flex-start',
  },
  featureIcon: {
    height: 42,
    width: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  featureTitle: { fontSize: 14, fontWeight: '800', color: '#302442' },
  featureDescription: { fontSize: 12, lineHeight: 17, marginTop: 4, color: '#6f627b' },
  sectionHeading: {
    marginTop: 29,
    marginBottom: 17,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  sectionTitle: { fontSize: 23, fontWeight: '800', letterSpacing: -0.6, color: '#24143d' },
  count: { fontSize: 11, fontWeight: '800', color: palette.textMuted, letterSpacing: 1 },
  unitNumber: { fontSize: 10, fontWeight: '700', color: '#bdc9e3', width: 39 },
  unitCard: {
    position: 'relative',
    minWidth: 0,
    overflow: 'hidden',
    borderRadius: radii.card,
    paddingHorizontal: 15,
    paddingVertical: 14,
    marginBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 76,
  },
  unitCardOrbit: {
    position: 'absolute',
    right: -28,
    top: -45,
    width: 115,
    height: 115,
    borderWidth: 1,
    borderRadius: 58,
    opacity: 0.42,
  },
  unitTag: { fontSize: 8, fontWeight: '800', color: '#bdc9e3', letterSpacing: 1.1 },
  unitTitle: { fontSize: 14, lineHeight: 19, fontWeight: '800', color: '#fff', marginTop: 5, flexShrink: 1, flexWrap: 'wrap' },
  unitCardFocused: { borderWidth: 2, borderColor: palette.focus },
  arrowCircle: {
    borderWidth: 1,
    borderColor: '#b998f0',
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitHeader: {
    backgroundColor: '#5921db',
    paddingHorizontal: 26,
    paddingTop: 22,
    paddingBottom: 35,
    borderBottomRightRadius: 38,
    overflow: 'hidden',
  },
  unitNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 34,
  },
  back: {
    width: 44,
    height: 44,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: 'transparent',
    backgroundColor: '#7445e5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backHovered: { opacity: 0.92 },
  navLabel: { fontSize: 11, fontWeight: '800', letterSpacing: 1.4, color: '#ede4ff' },
  headerEyebrow: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.3,
    color: '#fff',
    marginBottom: 9,
  },
  headerTitle: {
    fontSize: 30,
    lineHeight: 35,
    fontWeight: '800',
    letterSpacing: -1,
    color: '#fff',
    maxWidth: '85%',
    flexShrink: 1,
  },
  headerDecor: {
    position: 'absolute',
    width: 125,
    height: 125,
    borderRadius: 65,
    borderWidth: 1,
    borderColor: '#865ff0',
    right: -33,
    bottom: -55,
  },
  detailBody: { paddingHorizontal: 26, paddingTop: 30, paddingBottom: 35, width: '100%', alignSelf: 'center' },
  activityList: { gap: 10 },
  activityListWide: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  activity: {
    minWidth: 0,
    borderWidth: 1,
    borderColor: '#f0ebf6',
    borderRadius: 17,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    backgroundColor: '#fff',
  },
  activityIcon: {
    width: 48,
    height: 48,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityText: { flex: 1, minWidth: 0 },
  activityTitle: { fontSize: 15, fontWeight: '800', color: '#291a40' },
  activityDescription: { fontSize: 12, color: palette.textMuted, marginTop: 4 },
  flashcard: {
    minHeight: 250,
    backgroundColor: '#672be0',
    borderRadius: 22,
    padding: 25,
    justifyContent: 'space-between',
  },
  flashLabel: { fontSize: 10, letterSpacing: 1.2, fontWeight: '800', color: '#d9c7fa' },
  flashText: { fontSize: 23, lineHeight: 31, fontWeight: '800', color: '#fff' },
  flashHint: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: '#decdfd' },
  question: {
    fontSize: 18,
    lineHeight: 25,
    fontWeight: '700',
    color: '#342346',
    marginVertical: 24,
  },
  option: {
    borderWidth: 1,
    borderColor: '#eae3f2',
    padding: 17,
    borderRadius: 14,
    marginBottom: 10,
  },
  optionSelected: { borderColor: '#6329df', backgroundColor: '#f2ebff' },
  optionText: { color: '#4e405d', fontSize: 14 },
  optionSelectedText: { color: '#5921db', fontWeight: '700' },
  feedback: { marginTop: 14, color: '#6329df', fontWeight: '700', fontSize: 14 },
  readingCard: { marginTop: 23, padding: 24, borderRadius: 20, backgroundColor: '#f3edfd' },
  readingLabel: { fontSize: 10, letterSpacing: 1, fontWeight: '800', color: '#8655cf' },
  readingText: { fontSize: 18, lineHeight: 28, fontWeight: '700', color: '#3b2855', marginTop: 18 },
});
