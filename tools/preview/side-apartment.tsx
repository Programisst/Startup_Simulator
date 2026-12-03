// Вечер и переход ко сну без прохождения переписки — только для проверки сцены при npm run dev.
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useTranslation } from 'react-i18next';
import '../../src/ui/i18n';
import '../../src/ui/styles.css';
import { SideApartment } from '../../src/ui/sideview/SideApartment';

function Preview() {
  const { t } = useTranslation();
  const [finished, setFinished] = useState(false);
  const [slept, setSlept] = useState(0);
  return <div data-slept={slept}>
    <SideApartment opening={{
      app: <div style={{ padding: 32, color: '#332f35', background: '#fff7e6', height: '100%' }}>
        <p>{t('opening.friend.byeSleep')}</p>
        <button type="button" data-finish-opening onClick={() => setFinished(true)}>{t('room.prompt.bed')}</button>
      </div>,
      title: t('opening.appTitle'),
      finished,
      onSlept: () => setSlept(count => count + 1),
    }} />
  </div>;
}

createRoot(document.getElementById('root')!).render(<Preview />);
