import {
  Bath,
  Bike,
  BookOpen,
  Building2,
  Cctv,
  Clock,
  DoorOpen,
  Factory,
  Fingerprint,
  Flame,
  GraduationCap,
  Layers,
  MapPin,
  PawPrint,
  Snowflake,
  Sparkles,
  Sun,
  WashingMachine,
  Wifi,
} from 'lucide-react';

export function NexusLogo({ size = 36 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="10" fill="#0F766E" />
      <path
        d="M20 7.5C14.7533 7.5 10.5 11.7533 10.5 17C10.5 23.625 20 32.5 20 32.5C20 32.5 29.5 23.625 29.5 17C29.5 11.7533 25.2467 7.5 20 7.5Z"
        fill="#CCFBF1"
        fillOpacity="0.22"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M15.2 17.6L20 13.5L24.8 17.6V22.2C24.8 22.6418 24.4418 23 24 23H16C15.5582 23 15.2 22.6418 15.2 22.2V17.6Z"
        fill="#FFFFFF"
      />
      <rect x="18.7" y="18.8" width="2.6" height="4.2" rx="0.6" fill="#0F766E" />
    </svg>
  );
}

export function ZaloBadgeIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="6" fill="currentColor" fillOpacity="0.18" />
      <path
        d="M6.8 8.2H12.9L7.1 15.8H13.3M15.2 11.2V15.8M15.2 8.4V8.9M18.2 12.2C18.2 14.1 17 15.8 15.2 15.8"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function DynamicIcon({ name, className = 'w-5 h-5' }: { name: string; className?: string }) {
  switch (name) {
    case 'GraduationCap':
      return <GraduationCap className={className} />;
    case 'BookOpen':
      return <BookOpen className={className} />;
    case 'Factory':
      return <Factory className={className} />;
    case 'Building2':
      return <Building2 className={className} />;
    case 'Clock':
      return <Clock className={className} />;
    case 'DoorOpen':
      return <DoorOpen className={className} />;
    case 'Bath':
      return <Bath className={className} />;
    case 'Bike':
      return <Bike className={className} />;
    case 'Fingerprint':
      return <Fingerprint className={className} />;
    case 'Wifi':
      return <Wifi className={className} />;
    case 'Cctv':
      return <Cctv className={className} />;
    case 'Layers':
      return <Layers className={className} />;
    case 'Snowflake':
      return <Snowflake className={className} />;
    case 'Sun':
      return <Sun className={className} />;
    case 'Flame':
      return <Flame className={className} />;
    case 'Sparkles':
      return <Sparkles className={className} />;
    case 'PawPrint':
      return <PawPrint className={className} />;
    case 'WashingMachine':
      return <WashingMachine className={className} />;
    default:
      return <MapPin className={className} />;
  }
}
