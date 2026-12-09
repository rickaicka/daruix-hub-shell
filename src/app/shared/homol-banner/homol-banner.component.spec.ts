import { isHomolHostname } from './homol-banner.component';

describe('isHomolHostname', () => {
  it('identifies only the HML web hostname', () => {
    expect(isHomolHostname('homol.daruix-hub.com.br')).toBeTrue();
    expect(isHomolHostname('HOMOL.DARUIX-HUB.COM.BR')).toBeTrue();
    expect(isHomolHostname('daruix-hub.com.br')).toBeFalse();
    expect(isHomolHostname('localhost')).toBeFalse();
    expect(isHomolHostname('homol.daruix-hub.com.br.example.com')).toBeFalse();
  });
});
