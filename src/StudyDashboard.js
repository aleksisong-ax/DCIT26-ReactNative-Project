import React, { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ImageBackground,
  Animated,
  Easing,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import useResponsiveLayout from './responsive';
import { interaction, palette } from './designTokens';
import PwaInstallControl from './PwaInstallControl';
import useReducedMotion from './useReducedMotion';

// A fixed general-knowledge sample set; it is not personalized or refreshed daily.
const sampleChallengeQuestions = [
  {
    category: 'Science',
    question: 'Which gas makes up most of Earth’s atmosphere?',
    options: ['Oxygen', 'Nitrogen', 'Carbon dioxide'],
    answer: 1,
    note: 'Nitrogen makes up about 78% of Earth’s atmosphere.',
  },
  {
    category: 'Geography',
    question: 'What is the largest ocean on Earth?',
    options: ['Atlantic Ocean', 'Indian Ocean', 'Pacific Ocean'],
    answer: 2,
    note: 'The Pacific Ocean covers more area than all land on Earth combined.',
  },
  {
    category: 'History',
    question: 'Which ancient civilization built Machu Picchu?',
    options: ['The Inca', 'The Maya', 'The Roman Empire'],
    answer: 0,
    note: 'The Inca built Machu Picchu in the Andes Mountains in the 15th century.',
  },
  {
    category: 'Technology',
    question: 'What does CPU stand for?',
    options: ['Central Processing Unit', 'Computer Personal Utility', 'Core Program User'],
    answer: 0,
    note: 'The central processing unit executes instructions and processes data.',
  },
  {
    category: 'Language',
    question: 'Which word is closest in meaning to “concise”?',
    options: ['Detailed', 'Brief', 'Uncertain'],
    answer: 1,
    note: 'Concise writing gives information clearly using few words.',
  },
];

const NASA_APOD_ENDPOINT =
  'https://science.nasa.gov/wp-json/wp/v2/apod-basic?per_page=10';
const APOD_CACHE_KEY = '@studyprep/featured-apod-v1';
const offlineDiscovery = {
  title: 'Why does the sky appear blue?',
  explanation:
    'Blue light has shorter wavelengths and scatters more strongly through Earth’s atmosphere than red light.',
  date: '',
  credit: '',
  sourceUrl: '',
  imageUrl: '',
  alt: 'Blue sky with soft white clouds',
};

function getLocalDateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function decodeHtmlEntities(value) {
  const namedEntities = {
    amp: '&',
    apos: "'",
    gt: '>',
    hellip: '…',
    ldquo: '“',
    lsquo: '‘',
    mdash: '—',
    nbsp: ' ',
    ndash: '–',
    quot: '"',
    rdquo: '”',
    rsquo: '’',
    lt: '<',
  };
  return String(value || '')
    .replace(/&#x([\da-f]+);/gi, (_, code) => {
      try {
        return String.fromCodePoint(Number.parseInt(code, 16));
      } catch {
        return '';
      }
    })
    .replace(/&#(\d+);/g, (_, code) => {
      try {
        return String.fromCodePoint(Number.parseInt(code, 10));
      } catch {
        return '';
      }
    })
    .replace(/&([a-z]+);/gi, (entity, name) => namedEntities[name.toLowerCase()] || entity);
}

function htmlToPlainText(value) {
  return decodeHtmlEntities(
    String(value || '')
      .replace(/<!--([\s\S]*?)-->/g, ' ')
      .replace(/<br\s*\/?\s*>/gi, ' ')
      .replace(/<\/(?:p|div|li|h[1-6])\s*>/gi, ' ')
      .replace(/<[^>]*>/g, ' '),
  )
    .replace(/\bExplanation:\s*/i, '')
    .replace(/\bTomorrow['’]s picture:\s*.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isHttpsUrl(value) {
  return typeof value === 'string' && /^https:\/\/[^\s]+$/i.test(value);
}

function normalizeApodItem(item) {
  if (!item || typeof item !== 'object') return null;
  const title = htmlToPlainText(item.title);
  const explanation = htmlToPlainText(item.explanation);
  const date = typeof item.date === 'string' ? item.date : '';
  const sourceUrl = isHttpsUrl(item.permalink)
    ? item.permalink
    : isHttpsUrl(item.url)
      ? item.url
      : '';
  if (
    !title ||
    !explanation ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !sourceUrl
  ) {
    return null;
  }
  const copyright = htmlToPlainText(item.copyright);
  const credit = htmlToPlainText(item.credit || item.copyright);
  const imageUrl =
    item.media_type === 'image' && isHttpsUrl(item.hdurl)
      ? item.hdurl
      : '';
  return {
    title,
    explanation,
    date,
    credit,
    sourceUrl,
    imageUrl,
    alt: htmlToPlainText(item.alt) || `${title} astronomy image`,
  };
}

function parseApodCache(raw) {
  if (!raw) return null;
  try {
    const cached = JSON.parse(raw);
    const item = cached?.discovery;
    if (
      typeof cached?.requestedFor !== 'string' ||
      !item ||
      typeof item.title !== 'string' ||
      typeof item.explanation !== 'string' ||
      typeof item.date !== 'string' ||
      typeof item.sourceUrl !== 'string'
    ) {
      return null;
    }
    return cached;
  } catch {
    return null;
  }
}

function getExplanationPreview(text, expanded) {
  if (expanded || text.length <= 190) return text;
  const shortText = text.slice(0, 190);
  const lastSpace = shortText.lastIndexOf(' ');
  return `${shortText.slice(0, lastSpace > 130 ? lastSpace : shortText.length).trim()}…`;
}

function PressableStyle({ pressed, hovered, focused }, base, extra = []) {
  return [base, ...extra, hovered && styles.hovered, focused && styles.focused, pressed && styles.pressed];
}

function ProfileGlyph() {
  return (
    <View style={styles.profileGlyph} accessibilityElementsHidden>
      <View style={styles.profileHead} />
      <View style={styles.profileShoulders} />
    </View>
  );
}

function MotionView({ children, delay = 0, style }) {
  const reduceMotion = useReducedMotion();
  const progress = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    progress.stopAnimation();
    if (reduceMotion) {
      progress.setValue(1);
      return undefined;
    }
    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1,
      delay,
      duration: 360,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [delay, progress, reduceMotion]);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [14, 0],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

function AnimatedProgress({ value }) {
  const reduceMotion = useReducedMotion();
  const progress = useRef(new Animated.Value(value)).current;
  useEffect(() => {
    if (reduceMotion) {
      progress.setValue(value);
      return undefined;
    }
    const animation = Animated.timing(progress, {
      toValue: value,
      duration: 420,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, reduceMotion, value]);
  return (
    <Animated.View
      style={[
        styles.quizProgressFill,
        {
          width: progress.interpolate({
            inputRange: [0, 1],
            outputRange: ['0%', '100%'],
          }),
        },
      ]}
    />
  );
}

function AnimatedTabIcon({ selected, style, children }) {
  const reduceMotion = useReducedMotion();
  const progress = useRef(new Animated.Value(selected ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) {
      progress.setValue(selected ? 1 : 0);
      return undefined;
    }
    Animated.spring(progress, {
      toValue: selected ? 1 : 0,
      damping: 14,
      stiffness: 220,
      mass: 0.7,
      useNativeDriver: true,
    }).start();
  }, [progress, reduceMotion, selected]);
  return (
    <Animated.Text
      style={[
        style,
        {
          transform: [
            { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, -2] }) },
            { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.Text>
  );
}

export function HomeDashboard({
  onContinue,
  onDaily,
  onVocabulary,
  onMath,
  onLearn,
  onAccount,
  isDark,
  isDoomsday,
  onToggleTheme,
}) {
  const layout = useResponsiveLayout();
  const [revealed, setRevealed] = useState(false);
  const [featuredDiscovery, setFeaturedDiscovery] = useState(null);
  const [discoveryMode, setDiscoveryMode] = useState('loading');
  const [discoveryLoading, setDiscoveryLoading] = useState(true);
  const [discoveryImageFailed, setDiscoveryImageFailed] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadFeaturedDiscovery() {
      const requestedFor = getLocalDateKey();
      let cached = null;
      try {
        cached = parseApodCache(await AsyncStorage.getItem(APOD_CACHE_KEY));
        if (cached?.discovery && active) {
          setFeaturedDiscovery(cached.discovery);
          setDiscoveryImageFailed(false);
          setDiscoveryMode(
            cached.requestedFor === requestedFor ? 'cached' : 'stale',
          );
          setRevealed(false);
        }
        if (cached?.discovery && cached.requestedFor === requestedFor) {
          if (active) setDiscoveryLoading(false);
          return;
        }
      } catch {
        cached = null;
      }

      try {
        const response = await fetch(NASA_APOD_ENDPOINT, {
          headers: { Accept: 'application/json' },
        });
        if (!response.ok) throw new Error('NASA APOD request failed');
        const payload = await response.json();
        const availableItems = Array.isArray(payload)
          ? payload.map(normalizeApodItem).filter(Boolean)
          : [normalizeApodItem(payload)].filter(Boolean);
        const item = availableItems
          .filter((candidate) => candidate.date <= requestedFor)
          .sort((first, second) => second.date.localeCompare(first.date))[0];
        if (!item) throw new Error('NASA APOD response had no current discovery');

        try {
          await AsyncStorage.setItem(
            APOD_CACHE_KEY,
            JSON.stringify({ requestedFor, discovery: item }),
          );
        } catch {
          // Continue with the live response even when local storage is unavailable.
        }

        if (!active) return;
        setFeaturedDiscovery(item);
        setDiscoveryImageFailed(false);
        setDiscoveryMode('live');
        setRevealed(false);
      } catch {
        if (!active) return;
        if (cached?.discovery) {
          setFeaturedDiscovery(cached.discovery);
          setDiscoveryMode('offline-cache');
        } else {
          setFeaturedDiscovery(null);
          setDiscoveryMode('offline-sample');
        }
      } finally {
        if (active) setDiscoveryLoading(false);
      }
    }

    loadFeaturedDiscovery();
    return () => {
      active = false;
    };
  }, []);

  const displayDiscovery = featuredDiscovery || offlineDiscovery;
  const isLoadingDiscovery = discoveryLoading && !featuredDiscovery;
  const isOfflineSample = !featuredDiscovery && !isLoadingDiscovery;
  const discoveryImageUrl =
    featuredDiscovery?.imageUrl && !discoveryImageFailed
      ? featuredDiscovery.imageUrl
      : null;
  const discoveryImageSource = discoveryImageUrl
    ? { uri: discoveryImageUrl }
    : require('../assets/featured-sky.jpg');
  const discoveryImageAlt = discoveryImageUrl
    ? featuredDiscovery.alt
    : offlineDiscovery.alt;
  const discoveryMeta = featuredDiscovery
      ? `NASA APOD · ${featuredDiscovery.date}${
        discoveryMode !== 'live' ? ' · SAVED' : ''
      }`
    : isLoadingDiscovery
      ? 'NASA APOD · UPDATING'
      : 'OFFLINE SAMPLE · NOT LIVE';
  const discoveryTitle = isLoadingDiscovery
    ? 'Finding today’s discovery…'
    : displayDiscovery.title;
  const discoveryExplanation = isLoadingDiscovery
    ? 'Loading the latest Astronomy Picture of the Day.'
    : displayDiscovery.explanation;
  const discoveryBadge = featuredDiscovery ? 'ASTRONOMY' : 'SCIENCE';
  const discoveryPreview = getExplanationPreview(discoveryExplanation, revealed);
  const now = new Date();
  const dateLabel = new Intl.DateTimeFormat('en', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(now);
  const greeting =
    now.getHours() < 12
      ? 'Good morning.'
      : now.getHours() < 18
        ? 'Good afternoon.'
        : 'Good evening.';

  return (
    <ScrollView
      style={[styles.screen, isDark && darkStyles.screen, isDoomsday && doomsdayStyles.screen]}
      contentContainerStyle={[
        styles.homePage,
        {
          paddingHorizontal: layout.pagePadding,
          paddingBottom: 116,
          maxWidth: layout.contentMaxWidth,
        },
      ]}
    >
      <MotionView>
        <View style={styles.homeHeader}>
          <View style={styles.homeGreeting}>
            <Text numberOfLines={1} style={[styles.eyebrow, isDark && darkStyles.mutedText]}>{dateLabel}</Text>
            <Text style={[styles.homeTitle, isDark && darkStyles.primaryText]}>{greeting}</Text>
          </View>
          <View style={styles.homeHeaderActions}>
            <PwaInstallControl />
            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: isDark }}
              accessibilityLabel={`Switch to ${isDark ? 'light' : 'dark'} mode`}
              onPress={onToggleTheme}
              style={({ pressed, hovered, focused }) => [
                styles.themeButton,
                isDark && darkStyles.themeButton,
                isDoomsday && doomsdayStyles.themeButton,
                hovered && styles.hovered,
                focused && styles.focused,
                pressed && styles.pressed,
              ]}
            >
              <Text style={[
                styles.themeButtonIcon,
                isDark && darkStyles.themeButtonIcon,
                isDoomsday && doomsdayStyles.themeButtonIcon,
              ]}>
                {isDoomsday ? 'D' : isDark ? '☼' : '◐'}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open your materials and optional cloud settings"
              onPress={onAccount}
              style={({ pressed, hovered, focused }) => [
                ...PressableStyle({ pressed, hovered, focused }, styles.accountButton),
                isDoomsday && doomsdayStyles.accountButton,
              ]}
            >
              <ProfileGlyph />
            </Pressable>
          </View>
        </View>
      </MotionView>

      <View style={[styles.homeColumns, layout.splitLayout && styles.homeColumnsWide]}>
        <View style={[styles.homeColumn, layout.splitLayout && styles.homePrimary]}>
          <MotionView delay={55}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Start Learning how to learn"
              onPress={onContinue}
              style={({ pressed, hovered, focused }) => [
                ...PressableStyle({ pressed, hovered, focused }, styles.continueCard),
                isDoomsday && doomsdayStyles.continueCard,
              ]}
            >
              <Text style={styles.continueLabel}>START LEARNING</Text>
              <Text style={styles.continueTitle}>Learning how to learn</Text>
              <Text style={styles.continueSubtitle}>Unit 01 · Flashcard, quiz, or reviewer</Text>
              <View style={styles.continueFooter}>
                <Text style={styles.continueAction}>Choose how to study</Text>
                <View style={styles.continueArrow}><Text style={styles.continueArrowText}>↗</Text></View>
              </View>
              <View style={styles.continueOrbit} pointerEvents="none" />
            </Pressable>
          </MotionView>

          <MotionView delay={110}>
            <View style={styles.sectionHeading}>
              <Text style={[styles.sectionTitle, isDark && darkStyles.primaryText]}>Featured discovery</Text>
              <Text style={styles.dailyBadge}>{discoveryBadge}</Text>
            </View>
            <View style={[
              styles.dailyCard,
              revealed && styles.dailyCardRevealed,
              isDark && darkStyles.card,
              isDoomsday && doomsdayStyles.card,
            ]}>
            <ImageBackground
              source={discoveryImageSource}
              resizeMode="cover"
              style={styles.dailyArt}
              accessibilityRole="image"
              accessibilityLabel={discoveryImageAlt}
              onError={discoveryImageUrl ? () => setDiscoveryImageFailed(true) : undefined}
            />
            <View style={styles.dailyCopy}>
              <Text style={styles.dailyMeta}>{discoveryMeta}</Text>
              <Text style={[styles.dailyTitle, isDark && darkStyles.primaryText]}>{discoveryTitle}</Text>
              <Text style={[styles.dailyBody, isDark && darkStyles.bodyText]}>{discoveryPreview}</Text>
              {!isLoadingDiscovery ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: revealed }}
                  onPress={() => setRevealed((value) => !value)}
                  style={({ pressed, hovered, focused }) =>
                    PressableStyle({ pressed, hovered, focused }, styles.textAction)
                  }
                >
                  <Text style={styles.textActionLabel}>
                    {featuredDiscovery
                      ? revealed
                        ? 'Show less'
                        : 'Read the explanation'
                      : revealed
                        ? 'Hide sample answer'
                        : 'Reveal sample answer'}
                  </Text>
                  <Text style={styles.textActionArrow}>↗</Text>
                </Pressable>
              ) : null}
              {featuredDiscovery ? (
                <View style={styles.dailySourceRow}>
                  <Text numberOfLines={2} style={styles.dailyCredit}>
                    {featuredDiscovery.credit
                      ? `APOD credit: ${featuredDiscovery.credit}`
                      : 'Source: NASA Astronomy Picture of the Day'}
                  </Text>
                  <Pressable
                    accessibilityRole="link"
                    accessibilityLabel="Open the NASA Astronomy Picture of the Day source"
                    onPress={() => Linking.openURL(featuredDiscovery.sourceUrl).catch(() => {})}
                    style={({ pressed, hovered, focused }) => [
                      styles.dailySourceAction,
                      hovered && styles.hovered,
                      focused && styles.focused,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={styles.dailySourceLabel}>NASA ↗</Text>
                  </Pressable>
                </View>
              ) : isOfflineSample ? (
                <Text style={styles.dailyCredit}>
                  NASA feed unavailable · showing offline sample
                </Text>
              ) : null}
            </View>
            </View>
          </MotionView>
        </View>

        <View style={[styles.homeColumn, layout.splitLayout && styles.homeSecondary]}>
          <MotionView delay={layout.splitLayout ? 55 : 165}>
            <Pressable
            accessibilityRole="button"
            accessibilityLabel="Start a five-question sample challenge; this fixed set is not personalized"
            onPress={onDaily}
            style={({ pressed, hovered, focused }) => [
              ...PressableStyle({ pressed, hovered, focused }, styles.challengeCard),
              isDark && darkStyles.card,
              isDoomsday && doomsdayStyles.card,
            ]}
          >
            <View style={styles.challengeIcon}>
              <Text style={styles.challengeIconText}>✓</Text>
            </View>
            <View style={styles.challengeCopy}>
              <Text style={styles.challengeLabel}>SAMPLE CHALLENGE</Text>
              <Text style={[styles.challengeTitle, isDark && darkStyles.primaryText]}>Five questions. Two minutes.</Text>
              <Text style={[styles.challengeDescription, isDark && darkStyles.mutedText]}>Fixed set · not personalized</Text>
            </View>
            <View style={styles.challengeAction}>
              <Text style={styles.challengeActionText}>Start</Text>
              <Text style={styles.challengeActionArrow}>↗</Text>
            </View>
            </Pressable>
          </MotionView>

          <MotionView delay={layout.splitLayout ? 110 : 220}>
            <View style={[styles.sectionHeading, styles.topicHeading]}>
              <Text style={[styles.sectionTitle, isDark && darkStyles.primaryText]}>Explore by topic</Text>
              <Pressable
                accessibilityRole="button"
                onPress={onLearn}
                style={({ pressed, hovered, focused }) =>
                  PressableStyle({ pressed, hovered, focused }, styles.seeAllButton)
                }
              >
                <Text style={styles.seeAllText}>See all</Text>
              </Pressable>
            </View>
            <View style={styles.topicRow}>
              <TopicButton symbol="π" kind="math" title="Math" subtitle="Grades 1–6" onPress={onMath} isDark={isDark} isDoomsday={isDoomsday} />
              <TopicButton symbol="≡" kind="words" title="Words" subtitle="Daily quiz" onPress={onVocabulary} isDark={isDark} isDoomsday={isDoomsday} />
              <TopicButton symbol="◎" kind="general" title="General" subtitle="5 units" onPress={onLearn} isDark={isDark} isDoomsday={isDoomsday} />
            </View>
          </MotionView>

          <MotionView delay={layout.splitLayout ? 165 : 275}>
            <View style={[styles.homeNote, isDark && darkStyles.subtleCard, isDoomsday && doomsdayStyles.subtleCard]}>
              <Text style={styles.homeNoteIcon}>✦</Text>
              <View style={styles.homeNoteCopy}>
                <Text style={[styles.homeNoteTitle, isDark && darkStyles.primaryText]}>Your pace, your path</Text>
                <Text style={[styles.homeNoteText, isDark && darkStyles.bodyText]}>Explore lessons or create study materials whenever you’re ready.</Text>
              </View>
            </View>
          </MotionView>
        </View>
      </View>
    </ScrollView>
  );
}

function TopicButton({ symbol, kind, title, subtitle, onPress, isDark, isDoomsday }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}: ${subtitle}`}
      onPress={onPress}
      style={({ pressed, hovered, focused }) =>
        PressableStyle({ pressed, hovered, focused }, styles.topicCard, [
          isDark && darkStyles.card,
          isDoomsday && doomsdayStyles.card,
        ])
      }
    >
      <View style={[styles.topicSymbol, styles[`topic${kind}`]]}>
        <Text style={[styles.topicSymbolText, styles[`topicText${kind}`]]}>{symbol}</Text>
      </View>
      <Text style={[styles.topicTitle, isDark && darkStyles.primaryText]}>{title}</Text>
      <Text style={[styles.topicSubtitle, isDark && darkStyles.mutedText]}>{subtitle}</Text>
    </Pressable>
  );
}

export function DailyChallenge({ onBack, isDark, isDoomsday }) {
  const layout = useResponsiveLayout();
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const question = sampleChallengeQuestions[questionIndex];

  function submitAnswer() {
    if (selectedAnswer === null) return;
    const nextScore = score + (selectedAnswer === question.answer ? 1 : 0);
    setScore(nextScore);
    if (questionIndex === sampleChallengeQuestions.length - 1) {
      setFinished(true);
      return;
    }
    setQuestionIndex((current) => current + 1);
    setSelectedAnswer(null);
  }

  function restart() {
    setQuestionIndex(0);
    setSelectedAnswer(null);
    setScore(0);
    setFinished(false);
  }

  return (
    <ScrollView
      style={[styles.screen, isDark && darkStyles.screen, isDoomsday && doomsdayStyles.screen]}
      contentContainerStyle={[
        styles.challengePage,
        { paddingHorizontal: layout.pagePadding, maxWidth: layout.contentMaxWidth },
      ]}
    >
      <View style={styles.challengeHeader}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to Home"
          onPress={onBack}
          style={({ pressed, hovered, focused }) =>
            PressableStyle({ pressed, hovered, focused }, styles.backButton)
          }
        >
          <Text style={styles.backButtonText}>‹</Text>
        </Pressable>
        <View style={styles.challengeHeaderCopy}>
          <Text style={styles.challengeHeaderTitle}>Sample challenge</Text>
          <Text style={styles.challengeHeaderSubtitle}>Fixed question set · not personalized or refreshed daily</Text>
        </View>
        <View style={styles.challengeHeaderBadge}><Text style={styles.challengeHeaderBadgeText}>✓</Text></View>
      </View>
      <View style={styles.challengeContent}>
        {!finished ? (
          <>
            <View style={styles.quizProgressRow}>
              <View style={styles.quizProgressTrack}>
                <AnimatedProgress value={(questionIndex + 1) / sampleChallengeQuestions.length} />
              </View>
              <Text style={styles.quizProgressLabel}>{questionIndex + 1} / {sampleChallengeQuestions.length}</Text>
            </View>
            <Text style={[styles.eyebrow, isDark && darkStyles.mutedText]}>{question.category.toUpperCase()}</Text>
            <Text style={[styles.quizQuestion, isDark && darkStyles.primaryText]}>{question.question}</Text>
            <View style={styles.answerList}>
              {question.options.map((option, index) => (
                <Pressable
                  key={option}
                  accessibilityRole="button"
                  accessibilityState={{ selected: selectedAnswer === index }}
                  onPress={() => setSelectedAnswer(index)}
                  style={({ pressed, hovered, focused }) => [
                    styles.answerOption,
                    isDark && darkStyles.card,
                    isDoomsday && doomsdayStyles.card,
                    selectedAnswer === index && styles.answerOptionSelected,
                    selectedAnswer === index && isDark && darkStyles.selectedCard,
                    selectedAnswer === index && isDoomsday && doomsdayStyles.selectedCard,
                    hovered && styles.hovered,
                    focused && styles.focused,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={[styles.answerLetter, selectedAnswer === index && styles.answerLetterSelected]}>
                    {String.fromCharCode(65 + index)}
                  </Text>
                  <Text style={[styles.answerOptionText, isDark && darkStyles.primaryText]}>{option}</Text>
                </Pressable>
              ))}
            </View>
            {selectedAnswer !== null ? (
              <MotionView key={`${questionIndex}-${selectedAnswer}`}>
                <View style={[styles.answerNote, selectedAnswer === question.answer && styles.answerNoteCorrect]}>
                  <Text style={styles.answerNoteTitle}>
                    {selectedAnswer === question.answer ? 'Correct' : `Answer: ${question.options[question.answer]}`}
                  </Text>
                  <Text style={styles.answerNoteBody}>{question.note}</Text>
                </View>
              </MotionView>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: selectedAnswer === null }}
              disabled={selectedAnswer === null}
              onPress={submitAnswer}
              style={({ pressed, hovered, focused }) => [
                styles.primaryAction,
                selectedAnswer === null && styles.actionDisabled,
                hovered && styles.hovered,
                focused && styles.focused,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.primaryActionText}>
                {questionIndex === sampleChallengeQuestions.length - 1 ? 'See my result' : 'Next question'}
              </Text>
              <Text style={styles.primaryActionArrow}>↗</Text>
            </Pressable>
          </>
        ) : (
          <View style={styles.resultView}>
            <View style={styles.resultRing}>
              <Text style={styles.resultScore}>{score}</Text>
              <Text style={styles.resultOutOf}>OUT OF 5</Text>
            </View>
            <Text style={[styles.eyebrow, isDark && darkStyles.mutedText]}>SAMPLE COMPLETE</Text>
            <Text style={[styles.resultTitle, isDark && darkStyles.primaryText]}>
              {score >= 4 ? 'Brilliant work.' : score >= 2 ? 'Nice progress.' : 'Keep discovering.'}
            </Text>
            <Text style={[styles.resultDescription, isDark && darkStyles.bodyText]}>This fixed sample score isn’t saved, and the same questions appear each time you try it.</Text>
            <Pressable
              accessibilityRole="button"
              onPress={onBack}
              style={({ pressed, hovered, focused }) =>
                PressableStyle({ pressed, hovered, focused }, styles.primaryAction)
              }
            >
              <Text style={styles.primaryActionText}>Back to Home</Text>
              <Text style={styles.primaryActionArrow}>↗</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={restart}
              style={({ pressed, hovered, focused }) =>
                PressableStyle({ pressed, hovered, focused }, styles.restartAction)
              }
            >
              <Text style={styles.restartActionText}>Repeat sample set</Text>
            </Pressable>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

export function ProgressDashboard({ savedCount, onLearn, onMaterials, isDark, isDoomsday }) {
  const layout = useResponsiveLayout();
  return (
    <ScrollView
      style={[styles.screen, isDark && darkStyles.screen, isDoomsday && doomsdayStyles.screen]}
      contentContainerStyle={[
        styles.progressPage,
        { paddingHorizontal: layout.pagePadding, paddingBottom: 116, maxWidth: layout.contentMaxWidth },
      ]}
    >
      <View style={styles.progressHeader}>
        <View>
          <Text style={[styles.eyebrow, isDark && darkStyles.mutedText]}>YOUR LEARNING JOURNEY</Text>
          <Text style={[styles.progressTitle, isDark && darkStyles.primaryText]}>Progress</Text>
        </View>
        <View style={styles.progressMark}><Text style={styles.progressMarkText}>↗</Text></View>
      </View>
      <View style={styles.progressHero}>
        <Text style={styles.progressHeroEyebrow}>A GOOD PLACE TO BEGIN</Text>
        <Text style={styles.progressHeroTitle}>Build a learning rhythm that works for you.</Text>
        <Text style={styles.progressHeroBody}>
          Your study sessions and streaks aren’t tracked yet. Explore a lesson or try the fixed sample quiz whenever you’re ready.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={onLearn}
          style={({ pressed, hovered, focused }) =>
            PressableStyle({ pressed, hovered, focused }, styles.progressHeroAction)
          }
        >
          <Text style={styles.progressHeroActionText}>Explore lessons</Text>
          <Text style={styles.progressHeroActionArrow}>↗</Text>
        </Pressable>
        <View style={styles.progressHeroOrbit} pointerEvents="none" />
      </View>
      <View style={styles.progressSectionHeading}>
        <Text style={[styles.sectionTitle, isDark && darkStyles.primaryText]}>Your study space</Text>
      </View>
      <View style={styles.progressCards}>
        <Pressable
          accessibilityRole="button"
          onPress={onMaterials}
          style={({ pressed, hovered, focused }) =>
            PressableStyle({ pressed, hovered, focused }, styles.progressStatCard, [
              isDark && darkStyles.card,
              isDoomsday && doomsdayStyles.card,
            ])
          }
        >
          <View style={[styles.progressStatIcon, styles.progressStatIconPurple]}><Text style={styles.progressStatIconText}>＋</Text></View>
          <Text style={[styles.progressStatValue, isDark && darkStyles.primaryText]}>{savedCount ?? '—'}</Text>
          <Text style={[styles.progressStatLabel, isDark && darkStyles.primaryText]}>Saved materials</Text>
          <Text style={[styles.progressStatHint, isDark && darkStyles.mutedText]}>
            {savedCount === null ? 'Loading local materials' : 'Stored on this device'}
          </Text>
        </Pressable>
        <View style={[styles.progressStatCard, isDark && darkStyles.card, isDoomsday && doomsdayStyles.card]}>
          <View style={[styles.progressStatIcon, styles.progressStatIconTeal]}><Text style={styles.progressStatIconText}>✓</Text></View>
          <Text style={[styles.progressStatValue, isDark && darkStyles.primaryText]}>—</Text>
          <Text style={[styles.progressStatLabel, isDark && darkStyles.primaryText]}>Study sessions</Text>
          <Text style={[styles.progressStatHint, isDark && darkStyles.mutedText]}>Not tracked yet</Text>
        </View>
      </View>
      <View style={[styles.progressNotice, isDark && darkStyles.subtleCard, isDoomsday && doomsdayStyles.subtleCard]}>
        <Text style={styles.progressNoticeIcon}>i</Text>
        <Text style={[styles.progressNoticeText, isDark && darkStyles.bodyText]}>
          Only your saved-material count is shown here. No study streak or activity totals are being estimated.
        </Text>
      </View>
    </ScrollView>
  );
}

export function BottomNavigation({ active, onNavigate, isDark, isDoomsday }) {
  const items = [
    { key: 'home', icon: '⌂', label: 'Home' },
    { key: 'learn', icon: '▤', label: 'Learn' },
    { key: 'create', icon: '＋', label: 'Create' },
    { key: 'progress', icon: '▥', label: 'Progress' },
  ];
  return (
    <View style={[
      styles.bottomNav,
      isDark && darkStyles.bottomNav,
      isDoomsday && doomsdayStyles.bottomNav,
    ]} accessibilityRole="tablist">
      {items.map((item) => {
        const selected = active === item.key;
        return (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityLabel={item.label}
            accessibilityState={{ selected }}
            onPress={() => onNavigate(item.key)}
            style={({ pressed, hovered, focused }) => [
              styles.bottomNavItem,
              isDark && darkStyles.bottomNavItem,
              selected && styles.bottomNavItemSelected,
              selected && isDark && darkStyles.bottomNavItemSelected,
              selected && isDoomsday && doomsdayStyles.bottomNavItemSelected,
              hovered && styles.bottomNavItemHovered,
              focused && styles.focused,
              pressed && styles.pressed,
            ]}
          >
            <AnimatedTabIcon
              selected={selected}
              style={[
                styles.bottomNavIcon,
                selected && styles.bottomNavIconSelected,
                selected && isDoomsday && doomsdayStyles.accentText,
              ]}
            >
              {item.icon}
            </AnimatedTabIcon>
            <Text style={[
              styles.bottomNavLabel,
              isDark && darkStyles.mutedText,
              selected && styles.bottomNavLabelSelected,
              selected && isDoomsday && doomsdayStyles.accentText,
            ]}>{item.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  homePage: { width: '100%', alignSelf: 'center', paddingTop: 24 },
  homeHeader: {
    minHeight: 55,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 21,
  },
  homeGreeting: { flex: 1, minWidth: 0 },
  eyebrow: {
    color: '#7e6c99',
    fontSize: 9,
    lineHeight: 13,
    fontWeight: '800',
    letterSpacing: 1.25,
    marginBottom: 5,
  },
  homeTitle: { color: '#241b35', fontSize: 27, lineHeight: 32, fontWeight: '800', letterSpacing: -1 },
  homeHeaderActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  themeButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e5dfee',
    borderRadius: 14,
    backgroundColor: '#faf8fc',
  },
  themeButtonIcon: { color: '#5d38c7', fontSize: 19, fontWeight: '800' },
  accountButton: {
    position: 'relative',
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: '#5d38c7',
  },
  profileGlyph: { width: 21, height: 21, alignItems: 'center', justifyContent: 'center' },
  profileHead: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#fff', marginBottom: 2 },
  profileShoulders: { width: 15, height: 8, borderTopLeftRadius: 9, borderTopRightRadius: 9, backgroundColor: '#fff' },
  homeColumns: { width: '100%', gap: 22 },
  homeColumnsWide: { flexDirection: 'row', alignItems: 'flex-start', gap: 24 },
  homeColumn: { minWidth: 0 },
  homePrimary: { flex: 1.2 },
  homeSecondary: { flex: 0.9, paddingTop: 2 },
  continueCard: {
    position: 'relative',
    minHeight: 144,
    marginBottom: 21,
    padding: 20,
    overflow: 'hidden',
    borderRadius: 20,
    backgroundColor: '#5e39c8',
  },
  continueLabel: { color: '#d8ccf5', fontSize: 8, fontWeight: '800', letterSpacing: 1.3, marginBottom: 9 },
  continueTitle: { color: '#fff', fontSize: 18, lineHeight: 23, fontWeight: '800', maxWidth: '78%' },
  continueSubtitle: { color: '#d9d0ef', fontSize: 9, lineHeight: 14, marginTop: 5 },
  continueFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 13 },
  continueAction: { color: '#efe9ff', fontSize: 9, fontWeight: '800' },
  continueArrow: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)', borderRadius: 17 },
  continueArrowText: { color: '#fff', fontSize: 17 },
  continueOrbit: { position: 'absolute', right: -37, top: -55, width: 150, height: 150, borderRadius: 75, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  sectionHeading: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8, marginBottom: 12 },
  sectionTitle: { color: '#251a36', fontSize: 18, lineHeight: 23, fontWeight: '800', letterSpacing: -0.4 },
  dailyBadge: { color: '#276d76', fontSize: 8, fontWeight: '800', letterSpacing: 0.6, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 20, backgroundColor: '#e5f2f2' },
  dailyCard: { overflow: 'hidden', borderWidth: 1, borderColor: '#e9e3ee', borderRadius: 20, backgroundColor: '#faf9fc' },
  dailyCardRevealed: { backgroundColor: '#f1f6f6' },
  dailyArt: { position: 'relative', height: 92, overflow: 'hidden', backgroundColor: '#90cbed' },
  dailyCopy: { paddingHorizontal: 18, paddingVertical: 17 },
  dailyMeta: { color: '#28717a', fontSize: 8, lineHeight: 12, fontWeight: '800', letterSpacing: 0.9 },
  dailyTitle: { color: '#34283f', fontSize: 17, lineHeight: 22, fontWeight: '800', marginTop: 7 },
  dailyBody: { minHeight: 38, color: '#796e84', fontSize: 11, lineHeight: 17, marginTop: 7 },
  dailySourceRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 3 },
  dailyCredit: { flex: 1, minWidth: 0, color: '#8a7e92', fontSize: 8, lineHeight: 12 },
  dailySourceAction: { minHeight: 24, justifyContent: 'center', paddingHorizontal: 3 },
  dailySourceLabel: { color: '#5d38bd', fontSize: 8, fontWeight: '800' },
  textAction: { minHeight: 36, flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, marginTop: 9 },
  textActionLabel: { color: '#5d38bd', fontSize: 10, fontWeight: '800' },
  textActionArrow: { color: '#5d38bd', fontSize: 15 },
  challengeCard: { minHeight: 78, flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 20, padding: 12, borderWidth: 1, borderColor: '#ebe5f0', borderRadius: 17, backgroundColor: '#fff' },
  challengeIcon: { width: 43, height: 43, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: '#f8e7ef' },
  challengeIconText: { color: '#a14e78', fontSize: 20, fontWeight: '800' },
  challengeCopy: { flex: 1, minWidth: 0 },
  challengeLabel: { color: '#9d4d75', fontSize: 7, lineHeight: 11, fontWeight: '800', letterSpacing: 0.8 },
  challengeTitle: { color: '#34283f', fontSize: 11, lineHeight: 15, fontWeight: '800', marginTop: 2 },
  challengeDescription: { color: '#958a9d', fontSize: 8, lineHeight: 12, marginTop: 3 },
  challengeAction: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  challengeActionText: { color: '#5d38bd', fontSize: 9, fontWeight: '800' },
  challengeActionArrow: { color: '#5d38bd', fontSize: 14 },
  topicHeading: { marginTop: 0 },
  seeAllButton: { paddingHorizontal: 5, paddingVertical: 5 },
  seeAllText: { color: '#8f8498', fontSize: 9, fontWeight: '700' },
  topicRow: { flexDirection: 'row', gap: 8 },
  topicCard: { flex: 1, minWidth: 0, minHeight: 105, alignItems: 'flex-start', padding: 10, borderWidth: 1, borderColor: '#eee8f2', borderRadius: 15, backgroundColor: '#fbfafc' },
  topicSymbol: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', marginBottom: 8, borderRadius: 11 },
  topicSymbolText: { fontSize: 12, fontWeight: '800' },
  topicmath: { backgroundColor: '#e6eaf3' },
  topicwords: { backgroundColor: '#f7e7ef' },
  topicgeneral: { backgroundColor: '#e2f0f1' },
  topicTextmath: { color: '#40547e' },
  topicTextwords: { color: '#9c4e75' },
  topicTextgeneral: { color: '#25707a' },
  topicTitle: { color: '#382c43', fontSize: 10, lineHeight: 14, fontWeight: '800' },
  topicSubtitle: { color: '#7c7186', fontSize: 8, lineHeight: 12, marginTop: 2 },
  homeNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginTop: 16, padding: 13, borderRadius: 15, backgroundColor: '#f4f0f8' },
  homeNoteIcon: { color: '#7957bc', fontSize: 17, fontWeight: '800' },
  homeNoteCopy: { flex: 1 },
  homeNoteTitle: { color: '#453651', fontSize: 11, fontWeight: '800' },
  homeNoteText: { color: '#80748b', fontSize: 9, lineHeight: 14, marginTop: 4 },
  challengePage: { width: '100%', alignSelf: 'center', paddingTop: 0, paddingBottom: 32 },
  challengeHeader: { minHeight: 134, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 25, paddingTop: 25, paddingHorizontal: 20, paddingBottom: 24, marginHorizontal: -20, borderBottomRightRadius: 32, backgroundColor: '#3f527c' },
  challengeHeaderCopy: { flex: 1, minWidth: 0 },
  challengeHeaderTitle: { color: '#fff', fontSize: 23, fontWeight: '800' },
  challengeHeaderSubtitle: { color: '#d1d9eb', fontSize: 11, lineHeight: 16, marginTop: 5 },
  challengeHeaderBadge: { width: 35, height: 35, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#d7e1f5' },
  challengeHeaderBadgeText: { color: '#3f527c', fontSize: 16, fontWeight: '800' },
  backButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.14)' },
  backButtonText: { color: '#fff', fontSize: 31, lineHeight: 34 },
  challengeContent: { width: '100%', maxWidth: 620, alignSelf: 'center' },
  quizProgressRow: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 25 },
  quizProgressTrack: { flex: 1, height: 5, overflow: 'hidden', borderRadius: 3, backgroundColor: '#ece7f1' },
  quizProgressFill: { height: 5, borderRadius: 3, backgroundColor: '#6240c7' },
  quizProgressLabel: { color: '#81758b', fontSize: 9, fontWeight: '800' },
  quizQuestion: { color: '#30203f', fontSize: 21, lineHeight: 29, fontWeight: '800', marginBottom: 20 },
  answerList: { gap: 9 },
  answerOption: { minHeight: 55, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 13, paddingVertical: 10, borderWidth: 1, borderColor: '#e7e0ed', borderRadius: 14, backgroundColor: '#fff' },
  answerOptionSelected: { borderColor: '#6b45d4', backgroundColor: '#f5f1ff' },
  answerLetter: { width: 29, height: 29, textAlign: 'center', textAlignVertical: 'center', color: '#756687', borderRadius: 9, backgroundColor: '#f4f0f7', fontSize: 11, lineHeight: 29, fontWeight: '800' },
  answerLetterSelected: { color: '#fff', backgroundColor: '#6440ca' },
  answerOptionText: { flex: 1, color: '#53475f', fontSize: 14, lineHeight: 20 },
  answerNote: { marginTop: 14, padding: 14, borderRadius: 13, backgroundColor: '#fbecf0' },
  answerNoteCorrect: { backgroundColor: '#e8f5f0' },
  answerNoteTitle: { color: '#9b4a5f', fontSize: 12, fontWeight: '800' },
  answerNoteBody: { color: '#71617a', fontSize: 10, lineHeight: 15, marginTop: 4 },
  primaryAction: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 18, paddingHorizontal: 18, borderRadius: 14, backgroundColor: '#5f39c9' },
  primaryActionText: { color: '#fff', fontSize: 13, fontWeight: '800' },
  primaryActionArrow: { color: '#fff', fontSize: 17 },
  actionDisabled: { opacity: 0.45 },
  restartAction: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  restartActionText: { color: '#735f88', fontSize: 11, fontWeight: '700' },
  resultView: { alignItems: 'center', paddingTop: 24 },
  resultRing: { width: 126, height: 126, alignItems: 'center', justifyContent: 'center', marginBottom: 26, borderWidth: 8, borderTopColor: '#5c39c3', borderColor: '#eee9f7', borderRadius: 64, transform: [{ rotate: '18deg' }] },
  resultScore: { color: '#5c39c3', fontSize: 37, lineHeight: 42, fontWeight: '800', transform: [{ rotate: '-18deg' }] },
  resultOutOf: { color: '#8d8198', fontSize: 8, fontWeight: '800', transform: [{ rotate: '-18deg' }] },
  resultTitle: { color: '#251a36', fontSize: 24, fontWeight: '800', textAlign: 'center', marginTop: 7 },
  resultDescription: { maxWidth: 300, color: '#81758b', fontSize: 12, lineHeight: 19, textAlign: 'center', marginTop: 9, marginBottom: 16 },
  progressPage: { width: '100%', alignSelf: 'center', paddingTop: 27 },
  progressHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 22 },
  progressTitle: { color: '#251a36', fontSize: 30, lineHeight: 36, fontWeight: '800', letterSpacing: -1 },
  progressMark: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: '#eee8f8' },
  progressMarkText: { color: '#5c38c4', fontSize: 18, fontWeight: '800' },
  progressHero: { position: 'relative', overflow: 'hidden', padding: 22, borderRadius: 20, backgroundColor: '#9b4e76' },
  progressHeroEyebrow: { color: '#f0d5e2', fontSize: 8, fontWeight: '800', letterSpacing: 1.1 },
  progressHeroTitle: { maxWidth: 360, color: '#fff', fontSize: 22, lineHeight: 29, fontWeight: '800', marginTop: 8 },
  progressHeroBody: { maxWidth: 400, color: '#f0dbe4', fontSize: 11, lineHeight: 17, marginTop: 8 },
  progressHeroAction: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: 16, paddingHorizontal: 12, borderRadius: 11, backgroundColor: '#fff' },
  progressHeroActionText: { color: '#663857', fontSize: 10, fontWeight: '800' },
  progressHeroActionArrow: { color: '#663857', fontSize: 15 },
  progressHeroOrbit: { position: 'absolute', right: -35, bottom: -60, width: 155, height: 155, borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', borderRadius: 78 },
  progressSectionHeading: { marginTop: 25, marginBottom: 12 },
  progressCards: { flexDirection: 'row', gap: 10 },
  progressStatCard: { flex: 1, minHeight: 142, padding: 14, borderWidth: 1, borderColor: '#ece6f1', borderRadius: 16, backgroundColor: '#fff' },
  progressStatIcon: { width: 37, height: 37, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  progressStatIconPurple: { backgroundColor: '#eee8f8' },
  progressStatIconTeal: { backgroundColor: '#e2f0f1' },
  progressStatIconText: { color: '#5c38c4', fontSize: 18, fontWeight: '800' },
  progressStatValue: { color: '#302442', fontSize: 23, fontWeight: '800', marginTop: 10 },
  progressStatLabel: { color: '#473a53', fontSize: 10, fontWeight: '800', marginTop: 3 },
  progressStatHint: { color: '#92869c', fontSize: 8, lineHeight: 12, marginTop: 4 },
  progressNotice: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', marginTop: 12, padding: 13, borderRadius: 14, backgroundColor: '#f4f0f8' },
  progressNoticeIcon: { width: 18, height: 18, textAlign: 'center', color: '#6f54a2', borderRadius: 9, backgroundColor: '#e8def5', fontSize: 12, lineHeight: 18, fontWeight: '800' },
  progressNoticeText: { flex: 1, color: '#70647c', fontSize: 9, lineHeight: 14 },
  bottomNav: {
    position: 'absolute',
    zIndex: 20,
    right: 12,
    bottom: 10,
    left: 12,
    height: 68,
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(65,45,91,0.09)',
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.97)',
    shadowColor: '#302048',
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 8,
  },
  bottomNavItem: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', gap: 1, borderRadius: 13 },
  bottomNavItemSelected: { backgroundColor: '#f2eef9' },
  bottomNavItemHovered: { backgroundColor: '#f7f4fb' },
  bottomNavIcon: { color: '#998da2', fontSize: 18, lineHeight: 22, fontWeight: '700' },
  bottomNavIconSelected: { color: '#5d38c7' },
  bottomNavLabel: { color: '#92889b', fontSize: 8, lineHeight: 11, fontWeight: '700' },
  bottomNavLabelSelected: { color: '#5d38c7' },
  hovered: { opacity: 0.92 },
  focused: { borderWidth: 1, borderColor: palette.focus, shadowColor: palette.focus, shadowOpacity: 0.18, shadowRadius: 4, elevation: 2 },
  pressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
});

const darkStyles = StyleSheet.create({
  screen: { backgroundColor: '#19151f' },
  primaryText: { color: '#f4eff8' },
  bodyText: { color: '#b8adbf' },
  mutedText: { color: '#aaa0b4' },
  card: { backgroundColor: '#231e2a', borderColor: '#39303f' },
  selectedCard: { backgroundColor: '#322744', borderColor: '#8b6bea' },
  subtleCard: { backgroundColor: '#211c28' },
  themeButton: { backgroundColor: '#282130', borderColor: '#403649' },
  themeButtonIcon: { color: '#a98cf4' },
  bottomNav: {
    backgroundColor: 'rgba(31,26,37,0.98)',
    borderTopColor: '#39303f',
  },
  bottomNavItem: { backgroundColor: 'transparent' },
  bottomNavItemSelected: { backgroundColor: '#322744' },
});

const doomsdayStyles = StyleSheet.create({
  screen: { backgroundColor: '#090d0b' },
  card: { backgroundColor: '#121914', borderColor: '#29372c' },
  subtleCard: { backgroundColor: '#172019' },
  selectedCard: { backgroundColor: '#213426', borderColor: '#79aa6e' },
  themeButton: {
    backgroundColor: '#172019',
    borderColor: '#466044',
    shadowColor: '#78b568',
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 2,
  },
  themeButtonIcon: { color: '#b6e2a7', fontSize: 14 },
  accountButton: { backgroundColor: '#3e5940' },
  continueCard: {
    backgroundColor: '#26392a',
    borderWidth: 1,
    borderColor: '#4d664e',
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 20,
    elevation: 5,
  },
  bottomNav: {
    backgroundColor: 'rgba(11,16,13,0.98)',
    borderColor: '#29372c',
  },
  bottomNavItemSelected: { backgroundColor: '#253429' },
  accentText: { color: '#b0de9f' },
});
