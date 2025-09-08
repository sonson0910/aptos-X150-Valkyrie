import { AptosAddressResolverService } from '../services/AptosAddressResolverService';
import { ConfigurationService } from '../services/ConfigurationService';

describe('AptosAddressResolverService', () => {
    it('returns raw address as-is', async () => {
        const svc = AptosAddressResolverService.getInstance();
        const res = await svc.resolve('0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7');
        expect(res.source).toBe('raw');
    });

    it('falls back to raw source when cannot resolve', async () => {
        const svc = AptosAddressResolverService.getInstance();
        const res = await svc.resolve('$nonexistent', { skipCache: true });
        expect(res.source).toBe('raw');
    });

    it('resolves using local mapping via addMapping', async () => {
        const svc = AptosAddressResolverService.getInstance();
        await svc.clearCache();
        
        // Add mapping manually
        await svc.addMapping('bob', '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7');
        
        const res = await svc.resolve('bob', { skipCache: false });
        expect(res.address).toBe('0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c7');
        expect(res.source).toBe('mapping');
    });

    it('resolves via remote resolver (mocked fetch)', async () => {
        const cfg = ConfigurationService.getInstance();
        cfg.setSetting('aptosNameService', { mapping: {}, remoteResolvers: ['https://resolver.test/lookup'] });
        const svc = AptosAddressResolverService.getInstance();
        await svc.clearCache();
        (global.fetch as jest.Mock).mockResolvedValueOnce({ ok: true, json: async () => ({ address: '0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c8' }) });
        const res = await svc.resolve('$alice', { skipCache: true, network: 'testnet' });
        expect(res.address).toBe('0x1d8722ea96a35469a7e3563aa18147ae96e444e47fa8193a46945d419c0ad2c8');
        expect(res.source).toBe('name');
    });
});


