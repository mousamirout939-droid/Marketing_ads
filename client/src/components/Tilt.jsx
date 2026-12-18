import { useRef } from 'react';

/**
 * Wraps children in a perspective scene and tilts them toward the pointer.
 * Purely presentational: disabled for touch input and for people who prefer
 * reduced motion, so nothing moves unless someone is actively pointing at it.
 */
export default function Tilt({ className = '', max = 9, glare = true, children, ...rest }) {
  const ref = useRef(null);

  const reset = () => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--mx', '50%');
    el.style.setProperty('--my', '50%');
  };

  const move = (event) => {
    if (event.pointerType !== 'mouse') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width;
    const py = (event.clientY - rect.top) / rect.height;
    el.style.setProperty('--ry', `${(px - 0.5) * max * 2}deg`);
    el.style.setProperty('--rx', `${(0.5 - py) * max * 2}deg`);
    el.style.setProperty('--mx', `${px * 100}%`);
    el.style.setProperty('--my', `${py * 100}%`);
  };

  return (
    <div className={`scene ${className}`} onPointerMove={move} onPointerLeave={reset} {...rest}>
      <div ref={ref} className={`tilt ${glare ? 'tilt-glare' : ''}`}>
        {children}
      </div>
    </div>
  );
}
