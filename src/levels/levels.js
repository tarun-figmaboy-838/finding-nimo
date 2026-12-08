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
  options: ['1/4', '1/2', '3/4'],
  answer: '1/4',
  mechanism: 'pipe',
  learning: 'One whole tank is four equal parts. Each part is one-fourth.',
  vo: { question: null, equation: 'n_t_eq', equivalence: null },
};

export const LEVELS = [
  {
    id: 1, key: 'leaky', name: 'The Leaky Tank', bg: 'level1',
    current: '1/4', target: '3/4', action: 'add',
    options: ['1/4', '1/2', '3/4'], answer: '1/2',
    mechanism: 'goldenValve',
    learning: 'Adding fractions and recognising that 1/2 = 2/4.',
    vo: { question: 'n_q_1', equation: 'eq_1', equivalence: 'e_1_2_4' },
  },
  {
    id: 2, key: 'overflow', name: 'The Overflow Tank', bg: 'level2',
    current: '3/4', target: '1/2', action: 'drain',
    options: ['1/2', '1/4', '3/4'], answer: '1/4',
    mechanism: 'lowerGate',
    learning: 'Subtracting fractions.',
    vo: { question: 'n_q_2', equation: 'eq_2', equivalence: null },
  },
  {
    id: 3, key: 'triple', name: 'The Triple Tank', bg: 'level3',
    current: '1/3', target: '1', action: 'add',
    options: ['1/3', '3/3', '2/3'], answer: '2/3',
    mechanism: 'floatLever',
    learning: 'Completing a whole using thirds (3/3 = 1 whole).',
    vo: { question: 'n_q_3', equation: 'eq_3', equivalence: 'e_3_3' },
  },
  {
    id: 4, key: 'pressure', name: 'The Pressure Tank', bg: 'level4',
    current: '5/6', target: '1/3', action: 'drain',
    options: ['1/2', '1/6', '1/3', '2/3'], answer: '1/2',
    mechanism: 'pressureGauge',
    learning: 'Equivalent fractions (1/2 = 3/6) and subtraction.',
    vo: { question: 'n_q_4', equation: 'eq_4', equivalence: 'e_1_2_6' },
  },
  {
    id: 5, key: 'reservoir', name: 'The Forgotten Reservoir', bg: 'level5',
    current: '1/6', target: '5/6', action: 'add',
    options: ['1/6', '2/3', '1/3', '1/2'], answer: '2/3',
    mechanism: 'floatingPlatform',
    learning: 'Recognising that 4/6 = 2/3.',
    vo: { question: 'n_q_5', equation: 'eq_5', equivalence: 'e_2_3_6' },
  },
  {
    id: 6, key: 'factory', name: 'The Valve Factory', bg: 'level6',
    current: '7/8', target: '3/8', action: 'drain',
    options: ['1/8', '1/4', '3/8', '1/2'], answer: '1/2',
    mechanism: 'valveChain',
    learning: 'Subtraction with eighths and equivalent fractions (1/2 = 4/8).',
    vo: { question: 'n_q_6', equation: 'eq_6', equivalence: 'e_1_2_8' },
  },
  {
    id: 7, key: 'station', name: 'The Deep Underground Station', bg: 'level7',
    current: '1/4', target: '7/8', action: 'add',
    options: ['1/8', '5/8', '3/8', '1/2'], answer: '5/8',
    mechanism: 'waterLift',
    learning: 'Adding with different denominators (1/4 = 2/8).',
    vo: { question: 'n_q_7', equation: 'eq_7', equivalence: null },
  },
  {
    id: 8, key: 'oceangate', name: 'The Final Ocean Gate', bg: 'level8',
    current: '5/6', target: '1/6', action: 'drain',
    options: ['1/3', '1/2', '2/3', '1/6'], answer: '2/3',
    mechanism: 'floodgate',
    learning: 'Applying subtraction and equivalent fractions independently (2/3 = 4/6).',
    vo: { question: 'n_q_8', equation: 'eq_8', equivalence: 'e_2_3_6' },
  },
];

export const ALL_STAGES = [TUTORIAL, ...LEVELS];
