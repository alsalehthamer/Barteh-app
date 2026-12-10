const Tarneeb61Engine = require('./tarneeb61');
const TrixEngine = require('./trix');
const Tarneeb41Engine = require('./tarneeb41');

module.exports = {
  tarneeb61: {
    id: 'tarneeb61',
    name: 'طرنيب 61 (شراكة)',
    players: 4,
    create: (onUpdate) => new Tarneeb61Engine(onUpdate)
  },
  trix: {
    id: 'trix',
    name: 'تريكس (4 ممالك)',
    players: 4,
    create: (onUpdate) => new TrixEngine(onUpdate)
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
  }
};
