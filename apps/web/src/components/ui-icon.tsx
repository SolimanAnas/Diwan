import { uiIconSpriteStyle, type UiIconName } from './ui-icon-map';

const SIZES = {
  xs: 'size-4',
  sm: 'size-5',
  md: 'size-6',
  lg: 'size-7',
} as const;

export function UiIcon({
  name,
  size = 'sm',
  label,
  className = '',
}: {
  name: UiIconName;
  size?: keyof typeof SIZES;
  label?: string;
  className?: string;
}) {
  const style = uiIconSpriteStyle(name);
  return (
    <span
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-ui-icon={name}
      className={`inline-block shrink-0 bg-no-repeat ${SIZES[size]} ${className}`}
      style={style}
    />
  );
}
