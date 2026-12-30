module.exports = {
  ADMIN_ROLES: ['owner', 'staff'],
  TITLE_LEVELS: ['sum', 'aimag', 'uls'],
  // Цолгүй бөх (Wrestler.titleId = null)
  NO_TITLE: 'Залуу бөх',
  TOURNAMENT_STATUSES: ['draft', 'registration', 'closed', 'live', 'finished', 'cancelled'],
  MATCH_STATUSES: ['pending', 'live', 'done'],
  REQUEST_STATUSES: ['pending', 'approved', 'rejected'],
  // withdrawn: зөвшөөрөгдсөн бөхийг ажилтан оноолтоос өмнө хассан (reason-той)
  ENTRY_STATUSES: ['pending', 'approved', 'rejected', 'withdrawn'],
  SOCIAL_PROVIDERS: ['google', 'facebook'],
  // Бөх өөрөө засах хүсэлт гаргаж болох талбарууд
  PROFILE_FIELDS: ['weight', 'height', 'aimag', 'sum', 'club', 'phone'],
  MAX_TOURNAMENT_SIZE: 1024,
  // Алтан цом
  SEASON_STATUSES: ['draft', 'live', 'finished'],
  MEETING_STAGES: ['league', 'semifinal', 'third', 'final'],
  MEETING_STATUSES: ['scheduled', 'live', 'done', 'cancelled'],
};
