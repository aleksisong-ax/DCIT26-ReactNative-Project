import { useEffect, useMemo, useState } from 'react'
import studyPrepIcon from './studyprep-icon.png'
import {
  ArrowUpRight,
  BarChart3,
  BookOpen,
  ChevronLeft,
  CircleHelp,
  FileText,
  Home as HomeIcon,
  Layers,
  Moon,
  Plus,
  Shield,
  Sparkles,
  Sun,
  type LucideIcon,
} from 'lucide-react'

type Screen =
  | 'welcome'
  | 'home'
  | 'library'
  | 'unit'
  | 'flashcard'
  | 'quiz'
  | 'reviewer'
  | 'summary'
  | 'materials'
  | 'vocabulary'
  | 'math'
  | 'daily'
  | 'progress'
  | 'profile'
  | 'login'
  | 'signup'

type Material = {
  id: string
  kind: 'quiz' | 'flashcards' | 'notes' | 'summary' | 'reviewer'
  title: string
  content: string
}

type Theme = 'light' | 'dark' | 'doomsday'

const units = [
  {
    title: 'Learning how to learn',
    tag: 'The essentials',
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
    title: 'Building better habits',
    tag: 'Study routine',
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
    title: 'Focus & productivity',
    tag: 'Stay on track',
    color: '#1f7180',
    accent: '#86c3c8',
    fact: 'Removing distractions can help you focus on the task in front of you.',
    question: 'Which can support focused study?',
    options: ['More notifications', 'Fewer distractions', 'Multitasking constantly'],
    answer: 1,
    summary:
      'Choose a clear task, reduce distractions, and take breaks when needed.',
  },
  {
    title: 'Remembering more',
    tag: 'Memory tools',
    color: '#9a4e22',
    accent: '#f1ba94',
    fact: 'Spaced repetition means reviewing material at intervals over time.',
    question: 'What is spaced repetition?',
    options: ['Reviewing at intervals', 'Reading once', 'Avoiding practice'],
    answer: 0,
    summary:
      'Reviewing ideas over time gives you repeated opportunities to recall them.',
  },
]

const vocabulary = [
  ['resilient', 'able to recover quickly from difficulty'],
  ['diligent', 'showing careful and persistent effort'],
  ['vivid', 'producing powerful, clear images in the mind'],
  ['meticulous', 'showing very careful attention to detail'],
]

function Icon({
  name,
  size = 20,
}: {
  name: 'arrow' | 'back' | 'cards' | 'quiz' | 'book' | 'spark' | 'plus' | 'note' | 'home' | 'chart' | 'moon' | 'sun' | 'shield'
  size?: number
}) {
  const icons: Record<typeof name, LucideIcon> = {
    arrow: ArrowUpRight,
    back: ChevronLeft,
    cards: Layers,
    quiz: CircleHelp,
    book: BookOpen,
    spark: Sparkles,
    plus: Plus,
    note: FileText,
    home: HomeIcon,
    chart: BarChart3,
    moon: Moon,
    sun: Sun,
    shield: Shield,
  }
  const Component = icons[name]
  return <Component size={size} strokeWidth={1.8} aria-hidden="true" />
}

function Brand({ light = false }: { light?: boolean }) {
  return (
    <div className={`brand ${light ? 'brand-light' : ''}`}>
      <img className="brand-logo" src={studyPrepIcon} alt="StudyPrep app logo" />
      <span>StudyPrep<span className="brand-dot">.</span></span>
    </div>
  )
}

function BackButton({ onClick, label = 'Go back' }: { onClick: () => void; label?: string }) {
  return (
    <button className="icon-button" onClick={onClick} aria-label={label}>
      <Icon name="back" />
    </button>
  )
}

function App() {
  const [screen, setScreen] = useState<Screen>('welcome')
  const [unitIndex, setUnitIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [choice, setChoice] = useState<number | null>(null)
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem('studyprep-theme')
    if (saved === 'light' || saved === 'dark' || saved === 'doomsday') return saved
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  })
  const [materials, setMaterials] = useState<Material[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('studyprep-materials') || localStorage.getItem('prepcrux-materials') || '[]')
    } catch {
      return []
    }
  })
  const unit = units[unitIndex]
  const showBottomNav = (['home', 'library', 'materials', 'progress'] as Screen[]).includes(screen)

  useEffect(() => {
    localStorage.setItem('studyprep-materials', JSON.stringify(materials))
  }, [materials])
  useEffect(() => {
    localStorage.setItem('studyprep-theme', theme)
  }, [theme])

  const openUnit = (index: number) => {
    if (index === units.length) {
      setScreen('math')
      return
    }
    setUnitIndex(index)
    setChoice(null)
    setFlipped(false)
    setScreen('unit')
  }

  const openActivity = (next: Screen) => {
    setChoice(null)
    setFlipped(false)
    setScreen(next)
  }

  const toggleTheme = () => setTheme((current) => current === 'light' ? 'dark' : current === 'dark' ? 'light' : 'dark')
  const toggleDoomsdayTheme = () => setTheme((current) => current === 'doomsday' ? 'dark' : 'doomsday')

  return (
    <main className={`shell theme-${theme} ${theme !== 'light' ? 'theme-dark' : ''}`}>
      <section className="app-frame" aria-live="polite">
        <div className="screen" key={screen}>
          {screen === 'welcome' && <Welcome onStart={() => setScreen('home')} onLogin={() => setScreen('login')} />}
          {screen === 'home' && (
            <Home
              onContinue={() => openUnit(0)}
              onDaily={() => setScreen('daily')}
              onVocabulary={() => setScreen('vocabulary')}
              onMath={() => setScreen('math')}
              onProfile={() => setScreen('profile')}
              theme={theme}
              onToggleTheme={toggleTheme}
            />
          )}
          {screen === 'library' && (
            <Library
              onOpen={openUnit}
              onMaterials={() => setScreen('materials')}
              onVocabulary={() => setScreen('vocabulary')}
              savedCount={materials.length}
            />
          )}
          {screen === 'materials' && (
            <Materials
              materials={materials}
              setMaterials={setMaterials}
              onBack={() => setScreen('library')}
            />
          )}
          {screen === 'vocabulary' && <Vocabulary onBack={() => setScreen('library')} />}
          {screen === 'math' && <ElementaryMath onBack={() => setScreen('library')} />}
          {screen === 'daily' && <DailyChallenge onBack={() => setScreen('home')} />}
          {screen === 'progress' && <Progress />}
          {(['profile', 'login', 'signup'] as Screen[]).includes(screen) && (
            <AccountScreen
              screen={screen}
              onBack={() => setScreen(screen === 'profile' ? 'home' : 'profile')}
              onNavigate={setScreen}
              theme={theme}
              onToggleTheme={toggleTheme}
              onToggleDoomsdayTheme={toggleDoomsdayTheme}
            />
          )}
          {(['unit', 'flashcard', 'quiz', 'reviewer', 'summary'] as Screen[]).includes(screen) && (
            <UnitExperience
              screen={screen}
              unit={unit}
              unitIndex={unitIndex}
              flipped={flipped}
              setFlipped={setFlipped}
              choice={choice}
              setChoice={setChoice}
              onBack={() => setScreen(screen === 'unit' ? 'library' : 'unit')}
              onOpen={openActivity}
            />
          )}
        </div>
        {showBottomNav && <BottomNav active={screen} onNavigate={setScreen} />}
      </section>
      <p className="preview-note">Interactive browser preview · Your materials save on this device</p>
    </main>
  )
}

function BottomNav({ active, onNavigate }: { active: Screen; onNavigate: (screen: Screen) => void }) {
  const items = [
    ['home', 'home', 'Home'],
    ['library', 'book', 'Learn'],
    ['materials', 'plus', 'Create'],
    ['progress', 'chart', 'Progress'],
  ] as const
  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      {items.map(([screen, icon, label]) => (
        <button key={screen} className={active === screen ? 'active' : ''} onClick={() => onNavigate(screen)}>
          <span><Icon name={icon} size={19} /></span>
          {label}
        </button>
      ))}
    </nav>
  )
}

function Home({
  onContinue,
  onDaily,
  onVocabulary,
  onMath,
  onProfile,
  theme,
  onToggleTheme,
}: {
  onContinue: () => void
  onDaily: () => void
  onVocabulary: () => void
  onMath: () => void
  onProfile: () => void
  theme: Theme
  onToggleTheme: () => void
}) {
  const [revealed, setRevealed] = useState(false)
  const today = new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date())
  return (
    <div className="page home-page">
      <header className="home-header">
        <div><span className="eyebrow">{today}</span><h2>Good morning.</h2></div>
        <div className="home-header-actions">
          <button className="theme-button" aria-label={`Switch to ${theme === 'light' ? 'dark' : theme === 'doomsday' ? 'dark' : 'light'} mode`} onClick={onToggleTheme}>
            <Icon name={theme === 'light' ? 'moon' : theme === 'doomsday' ? 'shield' : 'sun'} size={18} />
          </button>
          <button className="profile-button" aria-label="Open profile and settings" onClick={onProfile}><span>AS</span><i /></button>
        </div>
      </header>
      <section className="daily-goal">
        <div className="goal-ring"><span>6</span><small>/ 10</small></div>
        <div><small>Today&apos;s learning goal</small><strong>Four minutes to go</strong><p>One quick challenge will get you there.</p></div>
        <button onClick={onDaily}>Go <Icon name="arrow" size={16} /></button>
      </section>
      <button className="continue-card" onClick={onContinue}>
        <span className="continue-label">Continue learning</span>
        <strong>Learning how to learn</strong>
        <small>Unit 01 · Flashcard next</small>
        <div className="continue-progress"><i /><span>35%</span></div>
        <span className="continue-arrow"><Icon name="arrow" /></span>
      </button>
      <div className="home-section-title"><h3>Today&apos;s discovery</h3><span className="daily-badge">Science</span></div>
      <article className={`daily-card ${revealed ? 'revealed' : ''}`}>
        <div className="daily-art" aria-hidden="true"><span /><i /><b>λ</b></div>
        <div className="daily-copy">
          <small>Daily knowledge · 2 min</small>
          <h3>Why does the sky appear blue?</h3>
          {revealed ? (
            <p>Blue light has shorter wavelengths and scatters more strongly through Earth&apos;s atmosphere than red light.</p>
          ) : (
            <p>There&apos;s more to the color above us than meets the eye.</p>
          )}
          <button onClick={() => setRevealed(!revealed)}>{revealed ? 'Hide answer' : 'Reveal the answer'} <Icon name="arrow" size={17} /></button>
        </div>
      </article>
      <button className="challenge-card" onClick={onDaily}>
        <span className="challenge-icon"><Icon name="quiz" size={25} /></span>
        <span><small>Daily challenge</small><strong>Five questions. Two minutes.</strong><em>Science · History · Geography</em></span>
        <span className="challenge-action">Start <Icon name="arrow" size={17} /></span>
      </button>
      <div className="home-section-title compact"><h3>Explore by topic</h3><span>See all</span></div>
      <div className="topic-row">
        <button onClick={onMath}><span className="topic-symbol math">π</span><strong>Math</strong><small>8 lessons</small></button>
        <button onClick={onVocabulary}><span className="topic-symbol words"><Icon name="book" size={17} /></span><strong>Words</strong><small>Daily quiz</small></button>
        <button onClick={onDaily}><span className="topic-symbol world">◎</span><strong>General</strong><small>New daily</small></button>
      </div>
    </div>
  )
}

function Welcome({ onStart, onLogin }: { onStart: () => void; onLogin: () => void }) {
  return (
    <div className="welcome">
      <header className="welcome-header">
        <Brand light />
        <button onClick={onLogin}>Log in</button>
      </header>
      <div className="hero-stage" aria-hidden="true">
        <div className="hero-glow" />
        <div className="hero-ring ring-one" />
        <div className="hero-ring ring-two" />
        <div className="study-card study-card-back">
          <span /><span /><span />
        </div>
        <div className="study-card study-card-main">
          <span className="study-card-check"><Icon name="quiz" size={20} /></span>
          <div className="sheet-lines"><i /><i /><i /></div>
          <div className="sheet-progress"><b /><b /><b /></div>
        </div>
        <div className="floating-card floating-card-left"><Icon name="book" size={21} /><i /></div>
        <div className="floating-card floating-card-right"><Icon name="quiz" size={23} /><i /></div>
      </div>
      <div className="welcome-copy">
        <h1>Study smarter.<br />Remember <em>more.</em></h1>
        <p>Turn anything you&apos;re learning into focused practice that actually sticks.</p>
      </div>
      <div className="welcome-actions">
        <button className="primary-button light-button" onClick={onStart}>
          Start learning <Icon name="arrow" />
        </button>
      </div>
    </div>
  )
}

function Library({
  onOpen,
  onMaterials,
  onVocabulary,
  savedCount,
}: {
  onOpen: (index: number) => void
  onMaterials: () => void
  onVocabulary: () => void
  savedCount: number
}) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All')
  const lessons = [
    ...units.map((item, index) => ({ ...item, index, group: index < 2 ? 'Study skills' : 'Wellbeing' })),
    { title: 'Elementary Mathematics', tag: 'Grades 1–6', color: '#3e527d', accent: '#afbedf', index: 4, group: 'Mathematics' },
  ]
  const visibleLessons = lessons.filter((item) => {
    const matchesFilter = filter === 'All' || item.group === filter
    const matchesQuery = `${item.title} ${item.tag} ${item.group}`.toLowerCase().includes(query.toLowerCase())
    return matchesFilter && matchesQuery
  })
  return (
    <div className="page library">
      <header className="library-header"><div><span className="eyebrow">Your learning library</span><h2>Learn</h2></div></header>
      <div className="title-row">
        <div><h3>Find your next topic</h3><p className="lead">Search lessons, skills, and practice units.</p></div>
        <div className="progress-ring"><span>5</span><small>units</small></div>
      </div>
      <label className="learn-search">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.8"/><path d="m16.5 16.5 4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search your library" />
        {query && <button onClick={() => setQuery('')} aria-label="Clear search">×</button>}
      </label>
      <div className="filter-row">
        {['All', 'Study skills', 'Wellbeing', 'Mathematics'].map((item) => <button key={item} className={filter === item ? 'active' : ''} onClick={() => setFilter(item)}>{item}</button>)}
      </div>
      <div className="action-grid">
        <button className="feature-action" onClick={onMaterials}>
          <span className="feature-icon violet"><Icon name="plus" /></span>
          <span><strong>Your materials</strong><small>{savedCount ? `${savedCount} saved` : 'Create your first set'}</small></span>
          <Icon name="arrow" />
        </button>
        <button className="feature-action" onClick={onVocabulary}>
          <span className="feature-icon rose"><Icon name="book" /></span>
          <span><strong>Vocabulary</strong><small>Daily word & quiz</small></span>
          <Icon name="arrow" />
        </button>
      </div>
      <button className="featured-path" onClick={() => onOpen(4)}>
        <span><small>Featured learning path</small><strong>Build your math confidence</strong><em>Grades 1–6 · 8 lessons · Guided practice</em></span>
        <span className="featured-path-art">π</span>
        <span className="featured-path-arrow"><Icon name="arrow" /></span>
      </button>
      <div className="section-heading"><h3>{filter === 'All' ? 'Explore your units' : filter}</h3><span>{visibleLessons.length} {visibleLessons.length === 1 ? 'result' : 'results'}</span></div>
      <div className="unit-list">
        {visibleLessons.map((item) => (
          <button
            className="unit-card"
            style={{ '--card': item.color, '--accent': item.accent } as React.CSSProperties}
            key={item.title}
            onClick={() => onOpen(item.index)}
          >
            <span className="unit-number">0{item.index + 1}</span>
            <span className="unit-copy"><small>{item.tag}</small><strong>{item.title}</strong></span>
            <span className="round-arrow"><Icon name="arrow" /></span>
          </button>
        ))}
        {visibleLessons.length === 0 && <div className="no-results"><Icon name="book" size={28} /><strong>No lessons found</strong><p>Try another search or category.</p></div>}
      </div>
    </div>
  )
}

function UnitExperience({
  screen,
  unit,
  unitIndex,
  flipped,
  setFlipped,
  choice,
  setChoice,
  onBack,
  onOpen,
}: {
  screen: Screen
  unit: typeof units[number]
  unitIndex: number
  flipped: boolean
  setFlipped: (value: boolean) => void
  choice: number | null
  setChoice: (value: number) => void
  onBack: () => void
  onOpen: (screen: Screen) => void
}) {
  const activities = [
    ['cards', 'Flashcard', 'Flip to reveal a key idea', 'flashcard'],
    ['quiz', 'Quick quiz', 'Put your knowledge to the test', 'quiz'],
    ['book', 'Reviewer', 'Get to know the essentials', 'reviewer'],
    ['spark', 'Summary', 'The big idea, in a nutshell', 'summary'],
  ] as const
  return (
    <div className="detail-page">
      <header className="unit-header" style={{ '--card': unit.color } as React.CSSProperties}>
        <div className="unit-nav"><BackButton onClick={onBack} /><span>{screen === 'unit' ? 'Your study unit' : 'Back to unit'}</span></div>
        <small>Unit 0{unitIndex + 1} · {unit.tag}</small>
        <h2>{unit.title}</h2>
        <div className="header-orbit" />
      </header>
      <div className="detail-content">
        {screen === 'unit' && <>
          <span className="eyebrow">Four ways to learn</span>
          <h3>Choose how to study</h3>
          <div className="activity-list">
            {activities.map(([icon, title, description, target], i) => (
              <button key={target} className="activity-card" onClick={() => onOpen(target)}>
                <span className={`activity-icon tone-${i}`}><Icon name={icon} /></span>
                <span><strong>{title}</strong><small>{description}</small></span>
                <Icon name="arrow" />
              </button>
            ))}
          </div>
        </>}
        {screen === 'flashcard' && <>
          <span className="eyebrow">Flashcard · 1 of 1</span><h3>Let&apos;s remember this.</h3>
          <button className={`flip-card ${flipped ? 'flipped' : ''}`} onClick={() => setFlipped(!flipped)}>
            <span className="card-label">{flipped ? 'The idea' : 'Quick question'}</span>
            <strong>{flipped ? unit.fact : `What's one key idea from ${unit.title.toLowerCase()}?`}</strong>
            <span className="flip-hint">Tap to flip <span>↻</span></span>
          </button>
        </>}
        {screen === 'quiz' && <>
          <span className="eyebrow">Quick quiz · 1 of 1</span><h3>Give it a try.</h3>
          <p className="question">{unit.question}</p>
          <div className="options">
            {unit.options.map((option, index) => (
              <button className={choice === index ? 'selected' : ''} onClick={() => setChoice(index)} key={option}>
                <span>{String.fromCharCode(65 + index)}</span>{option}
              </button>
            ))}
          </div>
          {choice !== null && <div className={`feedback ${choice === unit.answer ? 'correct' : ''}`}>
            <Icon name={choice === unit.answer ? 'spark' : 'quiz'} />
            <span><strong>{choice === unit.answer ? 'Exactly right.' : 'Almost there.'}</strong><small>{choice === unit.answer ? 'You’ve got the key idea.' : 'Try another answer.'}</small></span>
          </div>}
        </>}
        {(screen === 'reviewer' || screen === 'summary') && <>
          <span className="eyebrow">{screen === 'reviewer' ? 'Reviewer' : 'The short version'}</span>
          <h3>{screen === 'reviewer' ? 'The essentials.' : 'In a nutshell.'}</h3>
          <div className="reading-card">
            <span><Icon name="spark" /> {unit.tag}</span>
            <p>{screen === 'reviewer' ? unit.fact : unit.summary}</p>
            <div className="reading-rule" />
            <small>Take a moment to explain this idea in your own words.</small>
          </div>
        </>}
      </div>
    </div>
  )
}

function Materials({
  materials,
  setMaterials,
  onBack,
}: {
  materials: Material[]
  setMaterials: React.Dispatch<React.SetStateAction<Material[]>>
  onBack: () => void
}) {
  const [creating, setCreating] = useState(false)
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [kind, setKind] = useState<Material['kind']>('notes')
  const [importName, setImportName] = useState('')
  const save = () => {
    if (!title.trim() || !content.trim()) return
    setMaterials((current) => [{ id: crypto.randomUUID(), title: title.trim(), content: content.trim(), kind }, ...current])
    setTitle('')
    setContent('')
    setCreating(false)
  }
  return (
    <div className="sub-page">
      <SubHeader title="Your materials" subtitle="Create it once. Remember it longer." onBack={onBack} />
      <div className="sub-content">
        {!creating ? <>
          <button className="create-banner" onClick={() => setCreating(true)}>
            <span><Icon name="plus" size={26} /></span>
            <div><strong>Create study material</strong><small>Quiz, cards, notes, summary, or reviewer</small></div>
            <Icon name="arrow" />
          </button>
          <div className="section-heading"><h3>Your collection</h3><span>{materials.length} saved</span></div>
          {materials.length === 0 ? <div className="empty-state"><span><Icon name="note" size={30} /></span><h4>Nothing here yet</h4><p>Turn your notes into something you can come back to.</p></div> :
            <div className="saved-list">{materials.map((item) => <article key={item.id} className="saved-item">
              <span className="activity-icon tone-0"><Icon name={item.kind === 'flashcards' ? 'cards' : item.kind === 'quiz' ? 'quiz' : 'note'} /></span>
              <div><small>{item.kind}</small><strong>{item.title}</strong><p>{item.content}</p></div>
              <button aria-label={`Delete ${item.title}`} onClick={() => setMaterials((all) => all.filter((entry) => entry.id !== item.id))}>×</button>
            </article>)}</div>}
          <input
            id="document-import"
            className="file-input"
            type="file"
            accept=".pdf,.docx,.pptx,.png,.jpg,.jpeg"
            onChange={(event) => setImportName(event.target.files?.[0]?.name || '')}
          />
          <label className="import-button" htmlFor="document-import">
            <Icon name="note" /> {importName || 'Import PDF, Office, PNG, or JPG'}
          </label>
          <p className="import-note">Up to 10 MB · text extraction stays local in the native app</p>
        </> : <>
          <span className="eyebrow">New material</span><h3>Create your own</h3>
          <div className="format-grid">
            {(['quiz', 'flashcards', 'notes', 'summary', 'reviewer'] as Material['kind'][]).map((format) => (
              <button key={format} className={kind === format ? 'active' : ''} onClick={() => setKind(format)}>
                {format === 'flashcards' ? 'Cards' : format[0].toUpperCase() + format.slice(1)}
              </button>
            ))}
          </div>
          <label>Title<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Biology midterm" /></label>
          <label>{kind === 'flashcards' ? 'Front and back' : kind === 'quiz' ? 'Question and answer' : `Your ${kind}`}
            <textarea value={content} onChange={(e) => setContent(e.target.value)} placeholder={kind === 'flashcards' ? 'Separate the question and answer with a dash…' : kind === 'quiz' ? 'Write a question and its correct answer…' : `Write the ${kind} you want to remember…`} />
          </label>
          <button className="primary-button" disabled={!title.trim() || !content.trim()} onClick={save}>Save material <Icon name="arrow" /></button>
          <button className="text-button" onClick={() => setCreating(false)}>Cancel</button>
        </>}
      </div>
    </div>
  )
}

const mathTiers = [
  {
    title: 'Primary',
    grades: 'Grades 1–3',
    description: 'Build concrete foundations with numbers and everyday examples.',
    lessons: [
      ['Number sense', '123', 'Counting, place value, fractions'],
      ['Four basic operations', '+ −', 'Addition, subtraction, multiplication'],
      ['Word problem-solving', '?', 'Stories, clues, and bar models'],
      ['Everyday measurement', 'cm', 'Time, money, length, and mass'],
    ],
  },
  {
    title: 'Intermediate',
    grades: 'Grades 4–6',
    description: 'Move from concrete models toward abstract reasoning.',
    lessons: [
      ['Number sense', '123', 'Decimals, factors, ratios, integers'],
      ['Four basic operations', '× ÷', 'Fractions, decimals, order of operations'],
      ['Word problem-solving', '?', 'Multi-step strategies and checking'],
      ['Everyday measurement', 'm²', 'Area, volume, time, and conversions'],
    ],
  },
]

function ElementaryMath({ onBack }: { onBack: () => void }) {
  const [tier, setTier] = useState<number | null>(null)
  const [lesson, setLesson] = useState<number | null>(null)
  const [answer, setAnswer] = useState<number | null>(null)
  const selectedTier = tier === null ? null : mathTiers[tier]
  const selectedLesson = selectedTier && lesson !== null ? selectedTier.lessons[lesson] : null
  const goBack = () => {
    if (lesson !== null) { setLesson(null); setAnswer(null) }
    else if (tier !== null) setTier(null)
    else onBack()
  }
  return (
    <div className="sub-page math-page">
      <SubHeader
        title={selectedLesson?.[0] || selectedTier?.title || 'Elementary Mathematics'}
        subtitle={selectedTier?.grades || 'Grades 1–6'}
        onBack={goBack}
      />
      <div className="sub-content">
        {tier === null && <>
          <span className="eyebrow">Math learning path</span><h3>Choose a learning tier</h3>
          <p className="lead">Start with the level that feels right. Each lesson includes guided examples and practice.</p>
          <div className="tier-list">{mathTiers.map((item, index) => (
            <button key={item.title} className={`tier-card tier-${index}`} onClick={() => setTier(index)}>
              <small>{item.grades}</small><strong>{item.title}</strong><p>{item.description}</p><span>Explore lessons <Icon name="arrow" /></span>
            </button>
          ))}</div>
        </>}
        {selectedTier && lesson === null && <>
          <span className="eyebrow">{selectedTier.grades}</span><h3>Focus areas</h3>
          <div className="math-lessons">{selectedTier.lessons.map((item, index) => (
            <button key={item[0]} onClick={() => setLesson(index)}>
              <span>{item[1]}</span><div><strong>{item[0]}</strong><small>{item[2]} · 10 practice questions</small></div><Icon name="arrow" />
            </button>
          ))}</div>
        </>}
        {selectedLesson && <>
          <span className="eyebrow">Learn the basics</span><h3>{selectedLesson[0]}</h3>
          <div className="math-topic"><small>Key idea</small><p>{selectedLesson[2]}. Work through one step at a time, then check whether your answer makes sense.</p></div>
          <div className="section-heading"><h3>Try it yourself</h3><span>1 of 10</span></div>
          <div className="math-visual"><span>2</span><b>+</b><span>3 × 4</span></div>
          <p className="question">Using the order of operations, what is 2 + 3 × 4?</p>
          <div className="options">{['20', '14', '24'].map((option, index) => <button key={option} className={answer === index ? 'selected' : ''} onClick={() => setAnswer(index)}><span>{String.fromCharCode(65 + index)}</span>{option}</button>)}</div>
          {answer !== null && <div className={`feedback ${answer === 1 ? 'correct' : ''}`}><Icon name={answer === 1 ? 'spark' : 'quiz'} /><span><strong>{answer === 1 ? 'Correct.' : 'Try once more.'}</strong><small>Multiply first, then add.</small></span></div>}
        </>}
      </div>
    </div>
  )
}

const dailyQuestions = [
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
]

function DailyChallenge({ onBack }: { onBack: () => void }) {
  const [index, setIndex] = useState(0)
  const [choice, setChoice] = useState<number | null>(null)
  const [score, setScore] = useState(0)
  const [finished, setFinished] = useState(false)
  const item = dailyQuestions[index]
  const next = () => {
    if (choice === null) return
    const nextScore = score + (choice === item.answer ? 1 : 0)
    setScore(nextScore)
    if (index === dailyQuestions.length - 1) setFinished(true)
    else { setIndex(index + 1); setChoice(null) }
  }
  const restart = () => { setIndex(0); setChoice(null); setScore(0); setFinished(false) }
  return (
    <div className="sub-page daily-challenge-page">
      <SubHeader title="Daily challenge" subtitle="Five questions · About two minutes" onBack={onBack} />
      <div className="sub-content">
        {!finished ? <>
          <div className="quiz-progress"><div><i style={{ width: `${((index + 1) / dailyQuestions.length) * 100}%` }} /></div><span>{index + 1} / {dailyQuestions.length}</span></div>
          <span className="eyebrow">{item.category}</span>
          <h3>{item.question}</h3>
          <div className="options daily-options">
            {item.options.map((option, optionIndex) => (
              <button key={option} className={choice === optionIndex ? 'selected' : ''} onClick={() => setChoice(optionIndex)}>
                <span>{String.fromCharCode(65 + optionIndex)}</span>{option}
              </button>
            ))}
          </div>
          {choice !== null && <div className={`answer-note ${choice === item.answer ? 'correct' : ''}`}>
            <strong>{choice === item.answer ? 'Correct' : `Answer: ${item.options[item.answer]}`}</strong>
            <p>{item.note}</p>
          </div>}
          <button className="primary-button daily-next" disabled={choice === null} onClick={next}>
            {index === dailyQuestions.length - 1 ? 'See my result' : 'Next question'} <Icon name="arrow" />
          </button>
        </> : <div className="result-view">
          <span className="result-ring"><strong>{score}</strong><small>out of 5</small></span>
          <span className="eyebrow">Challenge complete</span>
          <h3>{score >= 4 ? 'Brilliant work.' : score >= 2 ? 'Nice progress.' : 'Keep discovering.'}</h3>
          <p>Come back tomorrow for five new questions and another chance to grow your streak.</p>
          <button className="primary-button" onClick={onBack}>Back to home <Icon name="arrow" /></button>
          <button className="text-button" onClick={restart}>Try this challenge again</button>
        </div>}
      </div>
    </div>
  )
}

function Progress() {
  const week = [55, 82, 38, 100, 68, 0, 0]
  return (
    <div className="page progress-page">
      <header className="progress-header"><div><span className="eyebrow">Your learning journey</span><h2>Progress</h2></div></header>
      <section className="streak-card">
        <div><small>Current streak</small><strong>5 days</strong><p>Your longest yet. One more session keeps it going.</p></div>
        <span className="streak-flame">5</span>
      </section>
      <div className="home-section-title compact"><h3>This week</h3><span>8 activities</span></div>
      <section className="week-chart">
        {week.map((height, index) => <div key={index}><span><i style={{ height: `${Math.max(height, 5)}%` }} /></span><small>{['M','T','W','T','F','S','S'][index]}</small></div>)}
      </section>
      <div className="stats-grid">
        <article><span className="activity-icon tone-0"><Icon name="quiz" /></span><strong>12</strong><small>Quizzes finished</small></article>
        <article><span className="activity-icon tone-2"><Icon name="cards" /></span><strong>38</strong><small>Cards reviewed</small></article>
      </div>
      <div className="home-section-title compact"><h3>Recent achievements</h3><span>View all</span></div>
      <article className="achievement"><span><Icon name="spark" /></span><div><strong>Curious mind</strong><small>Completed three daily challenges</small></div><em>New</em></article>
    </div>
  )
}

function AccountScreen({
  screen,
  onBack,
  onNavigate,
  theme,
  onToggleTheme,
  onToggleDoomsdayTheme,
}: {
  screen: Screen
  onBack: () => void
  onNavigate: (screen: Screen) => void
  theme: Theme
  onToggleTheme: () => void
  onToggleDoomsdayTheme: () => void
}) {
  const [reminders, setReminders] = useState(true)
  const [weeklySummary, setWeeklySummary] = useState(true)
  const [notice, setNotice] = useState('')
  const isForm = screen === 'login' || screen === 'signup'
  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    setNotice('This preview is ready to connect to the StudyPrep cloud account API.')
  }
  return (
    <div className="sub-page account-page">
      <SubHeader
        title={screen === 'login' ? 'Welcome back' : screen === 'signup' ? 'Create account' : 'Profile & settings'}
        subtitle={isForm ? 'Your learning, synced across devices.' : 'Manage your StudyPrep experience.'}
        onBack={onBack}
      />
      <div className="sub-content">
        {screen === 'profile' ? <>
          <section className="account-guest">
            <span className="guest-avatar">AS</span>
            <div><small>Local profile</small><h3>Alex Student</h3><p>Your learning progress is currently saved on this device.</p></div>
          </section>
          <section className="cloud-invite">
            <span className="feature-icon violet"><Icon name="spark" /></span>
            <div><strong>Keep your progress safe</strong><p>Sign in to sync materials, activity, and settings across your devices.</p></div>
            <div className="account-actions">
              <button className="primary-button" onClick={() => onNavigate('login')}>Log in</button>
              <button className="outline-button" onClick={() => onNavigate('signup')}>Create account</button>
            </div>
          </section>
          <div className="settings-heading"><h3>Preferences</h3></div>
          <div className="settings-list">
            <button onClick={onToggleTheme}>
              <span><strong>Dark mode</strong><small>{theme === 'dark' || theme === 'doomsday' ? 'On' : 'Off'}</small></span>
              <i className={theme === 'dark' || theme === 'doomsday' ? 'on' : ''}><b /></i>
            </button>
            <button className="limited-theme-setting" onClick={onToggleDoomsdayTheme}>
              <span><strong>Limited theme <em>Limited</em></strong><small>Obsidian metal &amp; reactor green</small></span>
              <i className={theme === 'doomsday' ? 'on' : ''}><b /></i>
            </button>
            <button onClick={() => setReminders(!reminders)}>
              <span><strong>Study reminders</strong><small>Daily reminder at 7:00 PM</small></span>
              <i className={reminders ? 'on' : ''}><b /></i>
            </button>
            <button onClick={() => setWeeklySummary(!weeklySummary)}>
              <span><strong>Weekly progress summary</strong><small>See your learning every Sunday</small></span>
              <i className={weeklySummary ? 'on' : ''}><b /></i>
            </button>
            <button className="settings-link"><span><strong>Daily goal</strong><small>10 minutes per day</small></span><Icon name="arrow" /></button>
            <button className="settings-link"><span><strong>Learning interests</strong><small>Science, mathematics, language</small></span><Icon name="arrow" /></button>
          </div>
          <div className="settings-heading"><h3>App</h3></div>
          <div className="settings-list compact-settings">
            <button className="settings-link"><span><strong>Privacy & data</strong></span><Icon name="arrow" /></button>
            <button className="settings-link"><span><strong>Help & feedback</strong></span><Icon name="arrow" /></button>
            <button className="settings-link"><span><strong>About StudyPrep</strong><small>Version 1.0</small></span><Icon name="arrow" /></button>
          </div>
        </> : <form className="auth-form" onSubmit={submit}>
          <span className="eyebrow">{screen === 'login' ? 'Continue learning' : 'Start your learning journey'}</span>
          <h3>{screen === 'login' ? 'Log in to StudyPrep' : 'Your account, your progress.'}</h3>
          <p>{screen === 'login' ? 'Access your saved materials and continue on any device.' : 'Create a free account to save progress and sync study materials.'}</p>
          {screen === 'signup' && <label>Display name<input required placeholder="How should we address you?" autoComplete="name" /></label>}
          <label>Email address<input required type="email" placeholder="you@example.com" autoComplete="email" /></label>
          <label>Password<input required type="password" placeholder="At least 8 characters" autoComplete={screen === 'login' ? 'current-password' : 'new-password'} minLength={8} /></label>
          {screen === 'signup' && <label className="consent-row"><input required type="checkbox" /><span>I agree to the Terms of Use and Privacy Policy.</span></label>}
          {screen === 'login' && <button type="button" className="forgot-button">Forgot password?</button>}
          <button className="primary-button" type="submit">{screen === 'login' ? 'Log in' : 'Create my account'} <Icon name="arrow" /></button>
          {notice && <div className="prototype-notice"><Icon name="note" /><span>{notice}</span></div>}
          <div className="auth-switch">
            <span>{screen === 'login' ? 'New to StudyPrep?' : 'Already have an account?'}</span>
            <button type="button" onClick={() => { setNotice(''); onNavigate(screen === 'login' ? 'signup' : 'login') }}>{screen === 'login' ? 'Create an account' : 'Log in'}</button>
          </div>
        </form>}
      </div>
    </div>
  )
}

function Vocabulary({ onBack }: { onBack: () => void }) {
  const daily = vocabulary[new Date().getDate() % vocabulary.length]
  const [mode, setMode] = useState<'menu' | 'daily' | 'quiz'>('menu')
  const [choice, setChoice] = useState<number | null>(null)
  const options = useMemo(() => [daily, ...vocabulary.filter((word) => word !== daily).slice(0, 2)], [daily])
  return (
    <div className="sub-page">
      <SubHeader title="Vocabulary" subtitle="Grow your word power." onBack={mode === 'menu' ? onBack : () => { setChoice(null); setMode('menu') }} />
      <div className="sub-content">
        {mode === 'menu' && <>
          <span className="eyebrow">Words worth knowing</span><h3>Explore language</h3>
          <p className="lead">Build a richer vocabulary, one curious word at a time.</p>
          <button className="word-feature" onClick={() => setMode('daily')}>
            <span className="word-feature-icon"><Icon name="book" size={23} /></span>
            <span className="word-feature-copy"><small>Word of the day</small><strong>{daily[0]}</strong></span>
            <span className="word-feature-action">Discover today&apos;s word <Icon name="arrow" size={17} /></span>
          </button>
          <button className="quiz-banner" onClick={() => setMode('quiz')}>
            <span className="feature-icon rose"><Icon name="quiz" /></span>
            <span><strong>Quick word quiz</strong><small>Choose the right meaning</small></span><Icon name="arrow" />
          </button>
        </>}
        {mode === 'daily' && <>
          <span className="eyebrow">Today&apos;s word</span>
          <div className="daily-word"><h3>{daily[0]}</h3><span>adjective</span></div>
          <div className="definition-card"><small>Definition</small><p>{daily[1]}.</p></div>
          <div className="example"><span>In a sentence</span><p>Her <strong>{daily[0]}</strong> approach helped her keep learning through every challenge.</p></div>
        </>}
        {mode === 'quiz' && <>
          <span className="eyebrow">Quick quiz · 1 of 1</span><h3>What does “{daily[0]}” mean?</h3>
          <div className="options vocabulary-options">{options.map((item, index) => <button key={item[0]} onClick={() => setChoice(index)} className={choice === index ? 'selected' : ''}><span>{String.fromCharCode(65 + index)}</span>{item[1]}</button>)}</div>
          {choice !== null && <div className={`feedback ${choice === 0 ? 'correct' : ''}`}><Icon name="spark" /><span><strong>{choice === 0 ? 'That’s it.' : 'Not quite.'}</strong><small>{choice === 0 ? 'A new word in your toolkit.' : 'Give it another try.'}</small></span></div>}
        </>}
      </div>
    </div>
  )
}

function SubHeader({ title, subtitle, onBack }: { title: string; subtitle: string; onBack: () => void }) {
  return <header className="sub-header"><BackButton onClick={onBack} /><div><h2>{title}</h2><p>{subtitle}</p></div><span className="mini-mark"><Icon name="spark" /></span></header>
}

export default App
