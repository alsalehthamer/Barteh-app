const Tarneeb61Engine = require('./tarneeb61');
const TrixEngine = require('./trix');
// لإضافة اللعبة الثالثة مستقبلاً، أنشئ ملفها وأضفه هنا بسطر واحد:
// const Game3Engine = require('./game3');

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
  }
};
