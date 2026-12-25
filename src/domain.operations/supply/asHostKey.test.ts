import { asHostKey } from './asHostKey';

describe('asHostKey', () => {
  test('one host on two models reads as two keys', () => {
    expect(asHostKey({ model: 'a/x', tag: 'wafer' })).not.toEqual(
      asHostKey({ model: 'a/y', tag: 'wafer' }),
    );
  });
});
