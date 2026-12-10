export function ComparisonControl({ enabled, value, onChange }: { enabled: boolean; value: 'before' | 'after'; onChange: (value: 'before' | 'after') => void }) { return <>
        {enabled && (
          <div
            className="comparison-control"
            role="group"
            aria-label="Intervention comparison"
          >
            {(['before', 'after'] as const).map((option) => (
              <button
                key={option}
                aria-pressed={value === option}
                onClick={() => onChange(option)}
              >
                {option === 'before' ? 'Before' : 'After'}
              </button>
            ))}
          </div>
        )}
</>; }
export function DimensionControl({ dimension, supports3D, onChange }: { dimension: '2d' | '3d'; supports3D: boolean; onChange: (value: '2d' | '3d') => void }) { return (
        <div className="dimension-control" aria-label="Map dimensions">
          {(['2d', '3d'] as const).map((value) => (
            <button
              key={value}
              aria-pressed={dimension === value}
              disabled={value === '3d' && !supports3D}
              title={
                value === '3d' && !supports3D ? '3D requires WebGL' : undefined
              }
              onClick={() => {
                onChange(value);
              }}
            >
              {value.toUpperCase()}
            </button>
          ))}
        </div>
); }
