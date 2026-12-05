export const EXAMPLE_REVIEW = {
  message: 'Build a modern website quickly.',
  result: {
    items: [
      { point: 'A website', status: 'confirmed', decision: 'deliverable', quote: 'website' },
      { point: 'Style', status: 'unclear', decision: 'style', quote: 'modern' },
      { point: 'Deadline', status: 'unclear', decision: 'deadline', quote: 'quickly' },
    ],
    dropped_count: 0,
    missing: ['Pages', 'Features', 'Content provider', 'Definition of done', 'Web address', 'Audience and market', 'Services wanted'],
    vague_words: [
      { word: 'modern', question: 'Can you share two or three websites whose look you like?' },
      { word: 'quickly', question: 'What date must the website be live by?' },
    ],
    brief: { confirmed: ['Deliverable: A website'], to_be_confirmed: ['Style', 'Pages', 'Features', 'Deadline'] },
    deliverables: ['A website'],
    questions: [
      { text: 'Which pages do you need on the website?', tag: 'Blocker', reason: 'Pages decide the size of the job.', gap: 'pages' },
      { text: 'What date must the website be live by?', tag: 'Blocker', reason: '“Quickly” can mean a week or three months.', gap: 'deadline' },
      { text: 'Can you share two or three websites whose look you like?', tag: 'Important', reason: '“Modern” means something different to everyone.', gap: 'style' },
    ],
  },
}
