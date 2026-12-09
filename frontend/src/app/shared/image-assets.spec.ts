import { getGrumpiImagePath, getObjectImagePath } from './image-assets';

describe('image asset paths', () => {
  it('uses the exact local filenames for Grumpidex and owned Grumpis', () => {
    expect(getGrumpiImagePath('001', 'how-to'))
      .toBe('assets/grumpis/howToGetGrumpis/_001._1.jpg');
    expect(getGrumpiImagePath('004', 'how-to'))
      .toBe('assets/grumpis/howToGetGrumpis/004.png');
    expect(getGrumpiImagePath('E5', 'how-to'))
      .toBe('assets/grumpis/howToGetGrumpis/E5.1.png');
    expect(getGrumpiImagePath('022', 'general'))
      .toBe('assets/grumpis/general/022.\u200e1.png');
  });

  it('matches known object labels to the real asset names', () => {
    expect(getObjectImagePath({ nombre: 'Poción' }))
      .toBe('assets/objects/Pocion.1.png');
    expect(getObjectImagePath({ id: 2 }))
      .toBe('assets/objects/Antidoto.1.png');
    expect(getObjectImagePath(2)).toBeNull();
    expect(getObjectImagePath({ nombre: 'sombrero' })).toBeNull();
  });
});
