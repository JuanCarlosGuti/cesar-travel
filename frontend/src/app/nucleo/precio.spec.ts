import { enPesos } from './precio';

describe('enPesos', () => {
  it('separa los miles con punto y no muestra decimales', () => {
    expect(enPesos(290000)).toBe('$290.000');
    expect(enPesos(1160000)).toBe('$1.160.000');
  });
});
