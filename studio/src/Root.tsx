import React from 'react';
import { Composition, Still } from 'remotion';
import { Promo16x9 } from './Promo16x9';
import { AppIcon512, FeatureGraphic1024 } from './StoreGraphics';
import { Trailer9x16 } from './Trailer9x16';

export const Root: React.FC = () => {
  return (
    <>
      <Composition
        id="Trailer9x16"
        component={Trailer9x16}
        durationInFrames={450}
        fps={30}
        width={1080}
        height={1920}
      />
      <Composition
        id="Promo16x9"
        component={Promo16x9}
        durationInFrames={450}
        fps={30}
        width={1920}
        height={1080}
      />
      <Still id="AppIcon512" component={AppIcon512} width={512} height={512} />
      <Still id="FeatureGraphic1024" component={FeatureGraphic1024} width={1024} height={500} />
    </>
  );
};
