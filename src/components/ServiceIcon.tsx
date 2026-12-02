import React from 'react';
import {
  Archive,
  BarChart3,
  Bell,
  BookMarked,
  BookOpen,
  Calendar,
  CheckSquare,
  Clapperboard,
  Cloud,
  Code2,
  Compass,
  Cpu,
  Database,
  DollarSign,
  FileSearch,
  FileText,
  Film,
  Flame,
  FlaskConical,
  Gauge,
  Globe,
  GraduationCap,
  HardDrive,
  Headphones,
  Home,
  Image,
  KeyRound,
  Languages,
  Layers,
  Layout,
  LineChart,
  Link2,
  ListChecks,
  LocateFixed,
  Luggage,
  Mail,
  MapPin,
  MessageSquare,
  MonitorPlay,
  Music,
  Newspaper,
  Package,
  Palette,
  Phone,
  PieChart,
  Plane,
  PlayCircle,
  Presentation,
  Search,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  StickyNote,
  Table,
  Tag,
  Terminal,
  TrendingUp,
  Tv,
  Type,
  Users,
  Video,
  Wallet,
  Wand2,
} from 'lucide-react';

interface ServiceIconProps {
  iconKey: string;
  className?: string;
}

export const ServiceIcon: React.FC<ServiceIconProps> = ({ iconKey, className = 'w-5 h-5' }) => {
  switch (iconKey) {
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'book-open':
      return <BookOpen className={className} />;
    case 'book-marked':
      return <BookMarked className={className} />;
    case 'cpu':
      return <Cpu className={className} />;
    case 'terminal':
      return <Terminal className={className} />;
    case 'layers':
      return <Layers className={className} />;
    case 'mail':
      return <Mail className={className} />;
    case 'video':
      return <Video className={className} />;
    case 'message-square':
      return <MessageSquare className={className} />;
    case 'smartphone':
      return <Smartphone className={className} />;
    case 'phone':
      return <Phone className={className} />;
    case 'users':
      return <Users className={className} />;
    case 'map-pin':
      return <MapPin className={className} />;
    case 'hard-drive':
      return <HardDrive className={className} />;
    case 'file-text':
      return <FileText className={className} />;
    case 'file-search':
      return <FileSearch className={className} />;
    case 'table':
      return <Table className={className} />;
    case 'presentation':
      return <Presentation className={className} />;
    case 'calendar':
      return <Calendar className={className} />;
    case 'sticky-note':
      return <StickyNote className={className} />;
    case 'check-square':
      return <CheckSquare className={className} />;
    case 'image':
      return <Image className={className} />;
    case 'clapperboard':
      return <Clapperboard className={className} />;
    case 'film':
      return <Film className={className} />;
    case 'globe':
      return <Globe className={className} />;
    case 'palette':
      return <Palette className={className} />;
    case 'play-circle':
      return <PlayCircle className={className} />;
    case 'music':
      return <Music className={className} />;
    case 'tv':
      return <Tv className={className} />;
    case 'monitor-play':
      return <MonitorPlay className={className} />;
    case 'headphones':
      return <Headphones className={className} />;
    case 'flask-conical':
      return <FlaskConical className={className} />;
    case 'wand-2':
      return <Wand2 className={className} />;
    case 'graduation-cap':
      return <GraduationCap className={className} />;
    case 'database':
      return <Database className={className} />;
    case 'trending-up':
      return <TrendingUp className={className} />;
    case 'bar-chart-3':
      return <BarChart3 className={className} />;
    case 'shield-check':
      return <ShieldCheck className={className} />;
    case 'archive':
      return <Archive className={className} />;
    case 'bell':
      return <Bell className={className} />;
    case 'compass':
      return <Compass className={className} />;
    case 'gauge':
      return <Gauge className={className} />;
    case 'type':
      return <Type className={className} />;
    case 'dollar-sign':
      return <DollarSign className={className} />;
    case 'cloud':
      return <Cloud className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'code-2':
      return <Code2 className={className} />;
    case 'search':
      return <Search className={className} />;
    case 'line-chart':
      return <LineChart className={className} />;
    case 'pie-chart':
      return <PieChart className={className} />;
    case 'tag':
      return <Tag className={className} />;
    case 'package':
      return <Package className={className} />;
    case 'home':
      return <Home className={className} />;
    case 'plane':
      return <Plane className={className} />;
    case 'languages':
      return <Languages className={className} />;
    case 'luggage':
      return <Luggage className={className} />;
    case 'locate-fixed':
      return <LocateFixed className={className} />;
    case 'key-round':
      return <KeyRound className={className} />;
    case 'wallet':
      return <Wallet className={className} />;
    case 'shopping-bag':
      return <ShoppingBag className={className} />;
    case 'newspaper':
      return <Newspaper className={className} />;
    case 'list-checks':
      return <ListChecks className={className} />;
    case 'layout':
      return <Layout className={className} />;
    default:
      return <Link2 className={className} />;
  }
};
