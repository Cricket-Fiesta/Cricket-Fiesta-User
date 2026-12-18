import CricketLoader from '@/components/CricketLoader';

export default function Loading() {
  return (
    <div className="cricket-loader-overlay" role="status" aria-label="Loading Cricket Fiesta">
      <CricketLoader />
    </div>
  );
}
