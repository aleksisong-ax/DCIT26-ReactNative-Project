import React from 'react';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import ArrowRight from 'lucide-react-native/icons/arrow-right';
import ArrowUpRight from 'lucide-react-native/icons/arrow-up-right';
import BookOpen from 'lucide-react-native/icons/book-open';
import BookOpenText from 'lucide-react-native/icons/book-open-text';
import Calculator from 'lucide-react-native/icons/calculator';
import ChartNoAxesColumnIncreasing from 'lucide-react-native/icons/chart-no-axes-column-increasing';
import Check from 'lucide-react-native/icons/check';
import CircleCheck from 'lucide-react-native/icons/circle-check';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import CircleHelp from 'lucide-react-native/icons/circle-help';
import Clock3 from 'lucide-react-native/icons/clock-3';
import Eye from 'lucide-react-native/icons/eye';
import EyeOff from 'lucide-react-native/icons/eye-off';
import FileText from 'lucide-react-native/icons/file-text';
import Hash from 'lucide-react-native/icons/hash';
import House from 'lucide-react-native/icons/house';
import Info from 'lucide-react-native/icons/info';
import Layers from 'lucide-react-native/icons/layers';
import Lightbulb from 'lucide-react-native/icons/lightbulb';
import ListChecks from 'lucide-react-native/icons/list-checks';
import Moon from 'lucide-react-native/icons/moon';
import Plus from 'lucide-react-native/icons/plus';
import RotateCcw from 'lucide-react-native/icons/rotate-ccw';
import Ruler from 'lucide-react-native/icons/ruler';
import Search from 'lucide-react-native/icons/search';
import ScanLine from 'lucide-react-native/icons/scan-line';
import Shield from 'lucide-react-native/icons/shield';
import Sun from 'lucide-react-native/icons/sun';
import Trash2 from 'lucide-react-native/icons/trash-2';
import Upload from 'lucide-react-native/icons/upload';
import UserRound from 'lucide-react-native/icons/user-round';
import X from 'lucide-react-native/icons/x';

const iconByName = {
  'arrow-left': ArrowLeft,
  'arrow-right': ArrowRight,
  'arrow-up-right': ArrowUpRight,
  'book-open': BookOpen,
  'book-open-text': BookOpenText,
  calculator: Calculator,
  'chart-no-axes-column-increasing': ChartNoAxesColumnIncreasing,
  check: Check,
  'circle-check': CircleCheck,
  'chevron-left': ChevronLeft,
  'circle-help': CircleHelp,
  'clock-3': Clock3,
  eye: Eye,
  'eye-off': EyeOff,
  'file-text': FileText,
  hash: Hash,
  house: House,
  info: Info,
  layers: Layers,
  lightbulb: Lightbulb,
  'list-checks': ListChecks,
  moon: Moon,
  plus: Plus,
  'rotate-ccw': RotateCcw,
  ruler: Ruler,
  search: Search,
  'scan-line': ScanLine,
  shield: Shield,
  sun: Sun,
  'trash-2': Trash2,
  upload: Upload,
  'user-round': UserRound,
  x: X,
};

export default function AppIcon({
  name,
  size = 18,
  color = '#5d38bd',
  strokeWidth = 2,
}) {
  const Icon = iconByName[name];
  if (!Icon) return null;

  return (
    <Icon
      size={size}
      color={color}
      strokeWidth={strokeWidth}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
