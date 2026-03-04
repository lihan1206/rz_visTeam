export declare class CryptoService {
    static encrypt(text: string): {
        value: string;
        iv: string;
        tag: string;
    };
    static decrypt(encrypted: string, ivHex: string, tagHex: string): string;
}
//# sourceMappingURL=crypto.service.d.ts.map