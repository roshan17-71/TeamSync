import React from 'react';
import { Loader, Screen } from '@/components/ui';

export default function IndexScreen() {
  return (
    <Screen>
      <Loader fullScreen message="Loading TeamSync..." />
    </Screen>
  );
}
