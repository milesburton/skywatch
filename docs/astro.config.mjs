// @ts-check
import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';

export default defineConfig({
  integrations: [
    starlight({
      title: 'Skywatch docs',
      description: 'How radar, ADS-B, AIS and other sensors watch the skies, seas and space over Europe.',
      sidebar: [
        { label: 'Overview', slug: 'index' },
        {
          label: 'Concepts',
          items: [
            { label: 'Radar horizon', slug: 'concepts/radar-horizon' },
            { label: 'Layered defence', slug: 'concepts/layers' },
            { label: 'Satellites and space', slug: 'concepts/space' },
            { label: 'Ballistic missiles', slug: 'concepts/ballistic' },
            { label: 'Fighter reaction time', slug: 'concepts/reaction' },
            { label: 'Ships, AIS and ADS-B', slug: 'concepts/ships-ais' },
            { label: 'The Mercator map', slug: 'concepts/mercator' },
          ],
        },
        {
          label: 'Guides',
          items: [
            { label: 'Using Skywatch', slug: 'guides/using' },
            { label: 'Writing a scenario', slug: 'guides/scenarios' },
            { label: 'Developing', slug: 'guides/developing' },
            { label: 'Hosting', slug: 'guides/hosting' },
          ],
        },
        {
          label: 'Reference',
          items: [
            { label: 'Architecture', slug: 'reference/architecture' },
            { label: 'Sensors and sources', slug: 'reference/sources' },
            { label: 'Credits and licences', slug: 'reference/attribution' },
            { label: 'Roadmap', slug: 'reference/roadmap' },
            { label: 'Plan: real traffic and radars', slug: 'reference/plan-real-data' },
          ],
        },
      ],
    }),
  ],
});
