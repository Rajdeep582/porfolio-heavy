export const profile = {
  name: 'Rajdeep Biswas',
  firstName: 'Rajdeep',
  lastName: 'Biswas',
  initials: 'RB',
  positioning: 'Software engineer. Philosopher by curiosity. Builds systems, then asks what they are for.',
  role: 'Software Engineer at Accenture',
  location: {
    city: 'Kolkata',
    region: 'West Bengal',
    country: 'India',
    countryCode: 'IN',
    lat: 22.57,
    lon: 88.36,
    timeZone: 'Asia/Kolkata',
  },
  education: 'B.Tech in Computer Science & Engineering (AI & ML) · Brainware University',
  currentRole: { title: 'Advanced Associate Software Engineer', org: 'Accenture' },

  /** Lines embedded in the clouds during the descent (CH 02). Keep each line short. */
  aboutLines: [
    'Engineer by profession. Philosopher by curiosity.',
    'I write code and wonder who is running it.',
    'B.Tech CSE (AI & ML) · Brainware University',
    'Based in Kolkata, India',
  ],
  bio: "Software engineer at Accenture, philosopher by curiosity, explorer of consciousness by choice. I build systems in Java, Python and JavaScript, and spend the rest of the time on the bigger codebase: existence. Both have bugs; I'm debugging both.",
  /** Path under /public, e.g. '/images/portrait.avif'. Leave empty to show the framed placeholder. */
  portrait: '' as string, // [PLACEHOLDER: portrait image]

  workstationLines: ['Everything starts here.', 'Every bug is a question. Some of them are philosophical.'],
};

export type Profile = typeof profile;
