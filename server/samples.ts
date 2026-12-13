import type { Review } from '../shared/model.ts'

// Editorial examples have fictional builders and telemetry. Real editions are
// written exclusively by the generator from GitHub's public evidence.
export const sampleReviews: Review[] = [
  {
    slug: 'orbital-architect',
    handle: 'mira-orbit',
    displayName: 'Mira Chen',
    themePalette: 'cobalt',
    applauseCount: 0,
    createdAt: '2026-12-05T12:00:00.000Z',
    stats: {
      repoCount: 6, stars: 268,
      languages: [{ name: 'TypeScript', count: 3 }, { name: 'Rust', count: 2 }, { name: 'Python', count: 1 }],
      months: [1, 2, 3, 2, 5, 4, 7, 6, 8, 12, 7, 3],
      velocityLabel: 'Indexed authored commits',
      scopeNote: 'Editorial sample. Mira, her repositories, and these measurements were created for this illustrated edition.',
      repos: [
        { name: 'orbit-kit', language: 'TypeScript', stars: 126, description: 'A browser atlas for satellite passes.' },
        { name: 'ephemeris-core', language: 'Rust', stars: 67, description: 'An orbit predictor small enough to run offline.' },
        { name: 'night-window', language: 'TypeScript', stars: 39, description: 'A field planner for backyard observers.' },
        { name: 'pass-clock', language: 'Rust', stars: 18 },
        { name: 'sky-ink', language: 'TypeScript', stars: 11 },
        { name: 'tle-notebook', language: 'Python', stars: 7 },
      ],
    },
    narrative: {
      source: 'sample',
      title: 'The Orbital Architect',
      manifesto: 'Build for the person standing outside in the dark, phone in one hand, trying to find a moving point of light.',
      chapters: [
        { title: 'A light crossing the roof', body: 'Mira began with a question from her back steps. When would the next satellite clear the roofline? Her Python tle-notebook turned a page of orbital elements into one usable answer.' },
        { title: 'A pocket-sized sky', body: 'Ephemeris-core moved the prediction into Rust so it could travel offline. The little engine found 67 stars. Pass-clock used the same arithmetic for a simpler job: telling someone when to look up.' },
        { title: 'A map for after dark', body: 'Orbit-kit gave the numbers a sky to move through. Its 126 stars made it the most widely bookmarked of her six repositories, while night-window kept the observer’s hands and eyes in mind.' },
        { title: 'Leave the porch light off', body: 'October brought twelve indexed commits. After reading The Stars: A New Way to See Them, Mira cut the legend down to three marks and took the map back outside to try it with a neighbor.' },
      ],
      signals: [
        { title: 'A portable core', body: 'Two Rust repositories carry the timing work from one instrument to the next.' },
        { title: 'An eye for the observer', body: 'Three TypeScript projects turn the same sky into a map, a planner, and a print.' },
        { title: 'One clear front door', body: 'Orbit-kit gathered 126 of the collection’s 268 stars.' },
      ],
      northStar: 'A neighborhood observing night could be Mira’s next release. Orbit-kit already answers where to look. The next instrument might help two people look together.',
    },
  },
  {
    slug: 'signal-keeper',
    handle: 'eli-on-air',
    displayName: 'Eli Vale',
    themePalette: 'vermilion',
    applauseCount: 0,
    createdAt: '2026-12-04T12:00:00.000Z',
    stats: {
      repoCount: 5, stars: 183,
      languages: [{ name: 'Python', count: 3 }, { name: 'C', count: 1 }, { name: 'JavaScript', count: 1 }],
      months: [2, 4, 5, 3, 6, 9, 8, 3, 5, 4, 2, 1],
      velocityLabel: 'Indexed authored commits',
      scopeNote: 'Editorial sample. Eli, his repositories, and these measurements were created for this illustrated edition.',
      repos: [
        { name: 'shortwave-diary', language: 'Python', stars: 91, description: 'A time-stamped notebook for field recordings.' },
        { name: 'quiet-band', language: 'C', stars: 42, description: 'Noise filtering on a pocket receiver.' },
        { name: 'dial-map', language: 'JavaScript', stars: 24 },
        { name: 'tape-index', language: 'Python', stars: 17 },
        { name: 'signal-check', language: 'Python', stars: 9 },
      ],
    },
    narrative: {
      source: 'sample',
      title: 'The Signal Keeper',
      manifesto: 'Tune slowly enough to hear the voice beneath the static. Write down the frequency so another listener can find it.',
      chapters: [
        { title: 'The kitchen radio', body: 'A half-heard call sign was the first entry in shortwave-diary. Eli’s Python notebook put frequency beside time and turned a shoebox of recordings into something another listener could search.' },
        { title: 'Room for a weak signal', body: 'Quiet-band put a filter in C on the receiver itself. The project drew 42 stars, but Eli’s favorite test was a weather report he could finally make out from his kitchen.' },
        { title: 'A dial you can share', body: 'June’s nine indexed commits included work on dial-map. That small JavaScript dial gave the neighborhood listening group a way to retrace a station without borrowing Eli’s equipment.' },
        { title: 'Keep the tape rolling', body: 'Reading a receiver repair manual cover to cover changed the way Eli wrote tape-index. A recording now keeps the conditions of the day alongside the voice, a detail he wished every old tape had kept.' },
      ],
      signals: [
        { title: 'A durable index', body: 'Three Python repositories give the recordings a record, an index, and a check.' },
        { title: 'Work close to the source', body: 'Quiet-band spends its C code on the receiver, where noise first enters the chain.' },
        { title: 'A notebook with readers', body: 'Shortwave-diary collected 91 of the five projects’ 183 stars.' },
      ],
      northStar: 'A shared listening atlas would bring Eli’s dial-map and tape-index together. One frequency could hold field notes from several kitchens.',
    },
  },
  {
    slug: 'terrain-mapper',
    handle: 'nia-contours',
    displayName: 'Nia Calder',
    themePalette: 'evergreen',
    applauseCount: 0,
    createdAt: '2026-12-03T12:00:00.000Z',
    stats: {
      repoCount: 4, stars: 156,
      languages: [{ name: 'Python', count: 2 }, { name: 'Go', count: 1 }, { name: 'Svelte', count: 1 }],
      months: [1, 2, 3, 6, 8, 5, 4, 9, 7, 3, 2, 1],
      velocityLabel: 'Indexed authored commits',
      scopeNote: 'Editorial sample. Nia, her repositories, and these measurements were created for this illustrated edition.',
      repos: [
        { name: 'contour-papers', language: 'Python', stars: 74, description: 'Foldable walking maps from open elevation tiles.' },
        { name: 'ridge-cache', language: 'Go', stars: 38, description: 'An offline tile packer for long walks.' },
        { name: 'trail-gazette', language: 'Svelte', stars: 28 },
        { name: 'slope-study', language: 'Python', stars: 16 },
      ],
    },
    narrative: {
      source: 'sample',
      title: 'The Terrain Mapper',
      manifesto: 'A map earns its place in a pocket when the battery dies, the path forks, and its smallest pencil line still makes sense.',
      chapters: [
        { title: 'A crease down the valley', body: 'Nia’s first contour-papers print put the trail junction directly on a fold. Moving it a few millimeters meant more on the hillside than any new feature in the Python renderer.' },
        { title: 'Beyond the last bar', body: 'Ridge-cache gave the map a Go companion. Packing elevation tiles before a walk let the next print survive a route with no reception, and earned the packer 38 stars.' },
        { title: 'Nine marks in August', body: 'August’s nine indexed commits coincided with the first walking-club edition. Trail-gazette let members mark the junctions they had missed and send the field notes back to the printer.' },
        { title: 'The map comes home', body: 'After reading The Living Mountain, Nia returned to slope-study to look for the features a contour could hide. The collection closed with four repositories and 156 stars, plus one map worn soft along the folds.' },
      ],
      signals: [
        { title: 'Print as a test', body: 'Contour-papers earned 74 stars by treating a folded sheet as the finished interface.' },
        { title: 'Offline by design', body: 'Ridge-cache carries the route through the last patch of reception.' },
        { title: 'A place for field notes', body: 'The Svelte trail-gazette puts observations from walkers back into the mapmaking process.' },
      ],
      northStar: 'Nia could give each walking-club route a seasonal edition. Pairing trail-gazette with contour-papers would let the next walker carry the last walker’s discoveries.',
    },
  },
]
