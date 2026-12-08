import React from 'react';
import { Layout } from './components/Layout.tsx';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { AboutPage } from './pages/AboutPage.tsx';
import { AlertsPage } from './pages/AlertsPage.tsx';
import { CoinDetailPage } from './pages/CoinDetailPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { EarlyMomentumPage } from './pages/EarlyMomentumPage.tsx';
import { MarketsPage } from './pages/MarketsPage.tsx';
import { MomentumScannerPage } from './pages/MomentumScannerPage.tsx';
import { SectorsPage } from './pages/SectorsPage.tsx';
import { WatchlistPage } from './pages/WatchlistPage.tsx';

const PageRouter: React.FC = () => {
  const { page } = useApp();

  switch (page) {
    case 'dashboard':
      return <DashboardPage />;
    case 'early-momentum':
      return <EarlyMomentumPage />;
    case 'markets':
      return <MarketsPage />;
    case 'gainers':
      return <MomentumScannerPage mode="gainers" />;
    case 'losers':
      return <MomentumScannerPage mode="losers" />;
    case 'sectors':
      return <SectorsPage />;
    case 'coin':
      return <CoinDetailPage />;
    case 'watchlist':
      return <WatchlistPage />;
    case 'alerts':
      return <AlertsPage />;
    case 'about':
      return <AboutPage />;
    default:
      return <DashboardPage />;
  }
};

export default function App() {
  return (
    <AppProvider>
      <Layout>
        <PageRouter />
      </Layout>
    </AppProvider>
  );
}
