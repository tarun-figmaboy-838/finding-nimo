// Data-driven level configuration. One shared gameplay scene renders all of these.
// current / target / options are fractions of the WHOLE tank.
// `mechanism` picks the level-specific reward animation; `bg` the painted environment.

export const TUTORIAL = {
  id: 0,
  key: 'tutorial',
  name: 'The Welcome Tank',
  bg: 'tutorial',
  current: '1/4',
  target: '2/4',
  action: 'add',
  options: ['1/4', '2/4', '3/4'],
  answer: '1/4',
  mechanism: 'pipe',
  learning: 'One whole tank is four equal parts. Each part is one-fourth.',
  vo: { question: null, equation: 'n_t_eq', equivalence: null },
};

// Like fractions only: in every level the water, the target and all choices
// share ONE denominator, so the answer is found by counting equal parts.
export const LEVELS = [
  {
    id: 1, key: 'leaky', name: 'The Leaky Tank', bg: 'level1',
    current: '1/4', target: '3/4', action: 'add',
    options: ['1/4', '2/4', '3/4'], answer: '2/4',
    mechanism: 'goldenValve',
    learning: 'Adding fourths: 1/4 + 2/4 = 3/4.',
    vo: { question: 'n_q_1', equation: 'eq_1', equivalence: null },
  },
  {
    id: 2, key: 'overflow', name: 'The Overflow Tank', bg: 'level2',
    current: '3/4', target: '2/4', action: 'drain',
    options: ['1/4', '2/4', '3/4'], answer: '1/4',
    mechanism: 'lowerGate',
    learning: 'Subtracting fourths: 3/4 - 1/4 = 2/4.',
    vo: { question: 'n_q_2', equation: 'eq_2', equivalence: null },
  },
  {
    id: 3, key: 'triple', name: 'The Triple Tank', bg: 'level3',
    current: '1/3', target: '3/3', action: 'add',
    options: ['1/3', '2/3', '3/3'], answer: '2/3',
    mechanism: 'floatLever',
    learning: 'Completing a whole with thirds: 1/3 + 2/3 = 3/3, one whole.',
    vo: { question: 'n_q_3', equation: 'eq_3', equivalence: null },
  },
  {
    id: 4, key: 'pressure', name: 'The Pressure Tank', bg: 'level4',
    current: '5/6', target: '2/6', action: 'drain',
    options: ['1/6', '2/6', '3/6', '4/6'], answer: '3/6',
    mechanism: 'pressureGauge',
    learning: 'Subtracting sixths: 5/6 - 3/6 = 2/6.',
    vo: { question: 'n_q_4', equation: 'eq_4', equivalence: null },
  },
  {
    id: 5, key: 'reservoir', name: 'The Forgotten Reservoir', bg: 'level5',
    current: '1/6', target: '5/6', action: 'add',
    options: ['2/6', '3/6', '4/6', '5/6'], answer: '4/6',
    mechanism: 'floatingPlatform',
    learning: 'Adding sixths: 1/6 + 4/6 = 5/6.',
    vo: { question: 'n_q_5', equation: 'eq_5', equivalence: null },
  },
  {
    id: 6, key: 'factory', name: 'The Valve Factory', bg: 'level6',
    current: '7/8', target: '3/8', action: 'drain',
    options: ['2/8', '3/8', '4/8', '5/8'], answer: '4/8',
    mechanism: 'valveChain',
    learning: 'Subtracting eighths: 7/8 - 4/8 = 3/8.',
    vo: { question: 'n_q_6', equation: 'eq_6', equivalence: null },
  },
  {
    id: 7, key: 'station', name: 'The Deep Underground Station', bg: 'level7',
    current: '2/8', target: '7/8', action: 'add',
    options: ['3/8', '4/8', '5/8', '6/8'], answer: '5/8',
    mechanism: 'waterLift',
    learning: 'Adding eighths: 2/8 + 5/8 = 7/8.',
    vo: { question: 'n_q_7', equation: 'eq_7', equivalence: null },
  },
  {
    id: 8, key: 'oceangate', name: 'The Final Ocean Gate', bg: 'level8',
    current: '6/6', target: '1/6', action: 'drain',
    options: ['3/6', '4/6', '5/6', '2/6'], answer: '5/6',
    mechanism: 'floodgate',
    learning: 'Subtracting sixths on your own: 6/6 - 5/6 = 1/6.',
    vo: { question: 'n_q_8', equation: 'eq_8', equivalence: null },
  },
];

export const ALL_STAGES = [TUTORIAL, ...LEVELS];
