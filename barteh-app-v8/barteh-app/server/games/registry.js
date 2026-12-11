const Tarneeb61Engine = require('./tarneeb61');
const TrixEngine = require('./trix');
const Tarneeb41Engine = require('./tarneeb41');

module.exports = {
  tarneeb61_team: {
    id: 'tarneeb61_team',
    name: 'طرنيب 61 (شراكة)',
    players: 4,
    create: (onUpdate) => new Tarneeb61Engine(onUpdate, 'team')
  },
  tarneeb61_solo: {
    id: 'tarneeb61_solo',
    name: 'طرنيب 61 (فردي)',
    players: 4,
    create: (onUpdate) => new Tarneeb61Engine(onUpdate, 'solo')
  },
  tarneeb61: {
    id: 'tarneeb61',
    name: 'طرنيب 61 (شراكة)',
    players: 4,
    create: (onUpdate) => new Tarneeb61Engine(onUpdate, 'team')
  },
  tarneeb41_team: {
    id: 'tarneeb41_team',
    name: 'الواحد وأربعين 41 (شراكة)',
    players: 4,
    create: (onUpdate) => new Tarneeb41Engine(onUpdate, 'team')
  },
  tarneeb41_solo: {
    id: 'tarneeb41_solo',
    name: 'الواحد وأربعين 41 (فردي)',
    players: 4,
    create: (onUpdate) => new Tarneeb41Engine(onUpdate, 'solo')
  },
  trix_team: {
    id: 'trix_team',
    name: 'تريكس (شراكة)',
    players: 4,
    create: (onUpdate) => new TrixEngine(onUpdate, 'team')
  },
  trix_solo: {
    id: 'trix_solo',
    name: 'تريكس (فردي)',
    players: 4,
    create: (onUpdate) => new TrixEngine(onUpdate, 'solo')
  },
  trix: {
    id: 'trix',
    name: 'تريكس (فردي)',
    players: 4,
    create: (onUpdate) => new TrixEngine(onUpdate, 'solo')
  }
};
