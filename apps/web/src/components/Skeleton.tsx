export function SkeletonCard() {
  return <div class="skeleton skeleton--card" aria-hidden="true" />;
}

export function SkeletonRow({ count = 6 }: { count?: number }) {
  return (
    <div class="row" aria-hidden="true">
      <div class="section-title">
        <div class="skeleton skeleton--line" style={{ height: '1.6rem', width: '14rem' }} />
      </div>
      <div class="row__scroller">
        {Array.from({ length: count }, (_, index) => (
          <SkeletonCard key={index} />
        ))}
      </div>
    </div>
  );
}

export function SkeletonGrid({ count = 12 }: { count?: number }) {
  return (
    <div class="grid" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <div class="skeleton" style={{ aspectRatio: '2 / 3', width: '100%' }} key={index} />
      ))}
    </div>
  );
}
