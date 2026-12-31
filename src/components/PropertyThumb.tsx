import { useState } from 'react';
import { Building2, Home, Landmark, Trees } from 'lucide-react';
import { type PropertyType } from '../types/crm';

interface PropertyThumbProps {
  src: string;
  alt: string;
  propertyType: PropertyType;
  className?: string;
}

export function PropertyThumb({ src, alt, propertyType, className = '' }: PropertyThumbProps) {
  const [failed, setFailed] = useState(false);

  const Icon =
    propertyType === 'bungalow'
      ? Home
      : propertyType === 'row_house'
        ? Landmark
        : propertyType === 'land'
          ? Trees
          : Building2;

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-slate-100 text-slate-400 select-none ${className}`}
        aria-label={alt}
      >
        <Icon className="w-6 h-6 stroke-[1.5]" />
        <span className="mt-1.5 text-[11px] font-medium text-slate-500 capitalize">
          {propertyType.replace('_', ' ')}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover bg-slate-100 ${className}`}
    />
  );
}
