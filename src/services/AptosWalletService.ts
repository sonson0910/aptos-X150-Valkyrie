/**
 * AptosWalletService - Main service for Aptos wallet management
 * 
 * This service provides the same interface as CardanoWalletService
 * but uses Aptos blockchain instead.
 * 
 * Features:
 * - Account management with Aptos addresses
 * - Transaction building and signing
 * - Balance queries
 * - UTXO management (adapted for Aptos resources)
 * - Network interaction via Aptos REST API
 */

import { Aptos, AptosConfig, Network, Account, Ed25519PrivateKey, Ed25519PublicKey } from '@aptos-labs/ts-sdk';
import logger from '../utils/Logger';
import { WalletAccount, Transaction } from '../types/wallet';
import { MemoryUtils } from '../utils/MemoryUtils';

export interface AptosTransactionRequest {
    to: string;
    amount: string; // in octas (1 APT = 10^8 octas)
    memo?: string;
}

export interface AptosNetworkConfig {
    name: 'mainnet' | 'testnet' | 'devnet';
    rpcUrl: string;
    chainId: number;
}

export class AptosWalletService {
    private static instance: AptosWalletService;
    private aptos: Aptos;
    private networkType: 'mainnet' | 'testnet' | 'devnet';
    private accounts: Map<number, Account> = new Map();
    private currentAccountIndex: number = 0;

    // Network configurations
    private static readonly NETWORKS: Record<string, AptosNetworkConfig> = {
        mainnet: {
            name: 'mainnet',
            rpcUrl: 'https://fullnode.mainnet.aptoslabs.com',
            chainId: 1
        },
        testnet: {
            name: 'testnet', 
            rpcUrl: 'https://fullnode.testnet.aptoslabs.com',
            chainId: 2
        },
        devnet: {
            name: 'devnet',
            rpcUrl: 'https://fullnode.devnet.aptoslabs.com', 
            chainId: 0
        }
    };

    public static getInstance(networkType: 'mainnet' | 'testnet' | 'devnet' = 'testnet'): AptosWalletService {
        if (!AptosWalletService.instance) {
            AptosWalletService.instance = new AptosWalletService(networkType);
        }
        return AptosWalletService.instance;
    }

    private constructor(networkType: 'mainnet' | 'testnet' | 'devnet' = 'testnet') {
        this.networkType = networkType;
        const networkConfig = AptosWalletService.NETWORKS[networkType];
        
        const config = new AptosConfig({
            network: networkType as Network,
            fullnode: networkConfig.rpcUrl
        });
        
        this.aptos = new Aptos(config);
        
        logger.info(`AptosWalletService initialized for ${networkType}`, 'AptosWalletService.constructor');
    }

    /**
     * Initialize wallet from mnemonic
     * @param mnemonic - Mnemonic phrase (12 or 24 words)
     * @returns Success status
     */
    async initializeFromMnemonic(mnemonic: string): Promise<boolean> {
        try {
            logger.debug('Initializing Aptos wallet from mnemonic', 'AptosWalletService.initializeFromMnemonic');
            
            // Clear existing accounts
            this.accounts.clear();
            
            // Create primary account from mnemonic
            const account = Account.fromDerivationPath(mnemonic, "m/44'/637'/0'/0'/0'");
            this.accounts.set(0, account);
            this.currentAccountIndex = 0;
            
            logger.info('Aptos wallet initialized successfully', 'AptosWalletService.initializeFromMnemonic', {
                address: account.accountAddress.toString(),
                network: this.networkType
            });
            
            return true;
        } catch (error) {
            logger.error('Failed to initialize Aptos wallet from mnemonic', 'AptosWalletService.initializeFromMnemonic', error);
            return false;
        }
    }

    /**
     * Generate new mnemonic
     * @param strength - Strength (128 = 12 words, 256 = 24 words)
     * @returns Mnemonic phrase
     */
    static generateMnemonic(strength: 128 | 256 = 128): string {
        try {
            const account = Account.generate();
            return account.mnemonic;
        } catch (error) {
            logger.error('Failed to generate mnemonic', 'AptosWalletService.generateMnemonic', error);
            throw new Error('Failed to generate mnemonic');
        }
    }

    /**
     * Create new account
     * @param accountIndex - Account index (0, 1, 2...)
     * @param name - Account name
     * @returns WalletAccount object
     */
    async createAccount(accountIndex: number = 0, name: string = 'Main Account'): Promise<WalletAccount> {
        try {
            logger.debug('Creating Aptos account', 'AptosWalletService.createAccount', { accountIndex, name });
            
            // If account already exists, return it
            if (this.accounts.has(accountIndex)) {
                const account = this.accounts.get(accountIndex)!;
                return {
                    index: accountIndex,
                    name,
                    address: account.accountAddress.toString(),
                    publicKey: account.publicKey.toString(),
                    balance: await this.getBalance(accountIndex)
                };
            }
            
            // Create new account
            const account = Account.generate();
            this.accounts.set(accountIndex, account);
            
            const walletAccount: WalletAccount = {
                index: accountIndex,
                name,
                address: account.accountAddress.toString(),
                publicKey: account.publicKey.toString(),
                balance: '0' // Will be updated when balance is queried
            };
            
            logger.info('Aptos account created successfully', 'AptosWalletService.createAccount', {
                accountIndex,
                address: walletAccount.address
            });
            
            return walletAccount;
        } catch (error) {
            logger.error('Failed to create Aptos account', 'AptosWalletService.createAccount', error);
            throw new Error('Failed to create account');
        }
    }

    /**
     * Get balance for account
     * @param accountIndex - Account index (default: 0)
     * @returns Balance in octas (1 APT = 10^8 octas)
     */
    async getBalance(accountIndex: number = 0): Promise<string> {
        try {
            const account = this.accounts.get(accountIndex);
            if (!account) {
                logger.warn('Account not found', 'AptosWalletService.getBalance', { accountIndex });
                return '0';
            }
            
            const resources = await this.aptos.getAccountResources({
                accountAddress: account.accountAddress
            });
            
            // Find APT coin resource
            const aptCoinResource = resources.find(
                (resource) => resource.type === '0x1::coin::CoinStore<0x1::aptos_coin::AptosCoin>'
            );
            
            if (!aptCoinResource) {
                return '0';
            }
            
            const balance = (aptCoinResource.data as any).coin.value;
            
            logger.debug('Balance retrieved', 'AptosWalletService.getBalance', {
                accountIndex,
                balance,
                address: account.accountAddress.toString()
            });
            
            return balance;
        } catch (error) {
            logger.error('Failed to get balance', 'AptosWalletService.getBalance', error);
            return '0';
        }
    }

    /**
     * Build transaction
     * @param fromAddress - Sender address
     * @param toAddress - Recipient address  
     * @param amount - Amount in octas
     * @param metadata - Optional metadata
     * @returns Transaction object
     */
    async buildTransaction(
        fromAddress: string,
        toAddress: string,
        amount: string,
        metadata?: any
    ): Promise<Transaction> {
        try {
            logger.debug('Building Aptos transaction', 'AptosWalletService.buildTransaction', {
                fromAddress,
                toAddress,
                amount
            });
            
            // Find sender account
            const senderAccount = Array.from(this.accounts.values()).find(
                account => account.accountAddress.toString() === fromAddress
            );
            
            if (!senderAccount) {
                throw new Error('Sender account not found');
            }
            
            // Create transaction
            const transaction = await this.aptos.transferCoinTransaction({
                sender: senderAccount.accountAddress,
                recipient: toAddress,
                amount: BigInt(amount)
            });
            
            const tx: Transaction = {
                id: `aptos_tx_${Date.now()}`,
                from: fromAddress,
                to: toAddress,
                amount,
                fee: '0', // Will be calculated during signing
                status: 'pending',
                timestamp: new Date(),
                metadata,
                rawTransaction: transaction,
                isOffline: false
            };
            
            logger.info('Aptos transaction built successfully', 'AptosWalletService.buildTransaction', {
                transactionId: tx.id
            });
            
            return tx;
        } catch (error) {
            logger.error('Failed to build Aptos transaction', 'AptosWalletService.buildTransaction', error);
            throw new Error('Failed to build transaction');
        }
    }

    /**
     * Sign transaction
     * @param transaction - Transaction to sign
     * @param accountIndex - Account index to sign with
     * @returns Signed transaction
     */
    async signTransaction(transaction: Transaction, accountIndex: number = 0): Promise<string> {
        try {
            logger.debug('Signing Aptos transaction', 'AptosWalletService.signTransaction', {
                transactionId: transaction.id,
                accountIndex
            });
            
            const account = this.accounts.get(accountIndex);
            if (!account) {
                throw new Error('Account not found');
            }
            
            if (!transaction.rawTransaction) {
                throw new Error('Raw transaction not found');
            }
            
            // Sign the transaction
            const signedTransaction = await this.aptos.signTransaction({
                signer: account,
                transaction: transaction.rawTransaction
            });
            
            const signedTxHex = signedTransaction.bcsToHex();
            
            logger.info('Aptos transaction signed successfully', 'AptosWalletService.signTransaction', {
                transactionId: transaction.id
            });
            
            return signedTxHex;
        } catch (error) {
            logger.error('Failed to sign Aptos transaction', 'AptosWalletService.signTransaction', error);
            throw new Error('Failed to sign transaction');
        }
    }

    /**
     * Submit transaction to network
     * @param signedTransaction - Signed transaction hex
     * @returns Transaction hash
     */
    async submitTransaction(signedTransaction: string): Promise<string> {
        try {
            logger.debug('Submitting Aptos transaction', 'AptosWalletService.submitTransaction');
            
            const response = await this.aptos.submitTransaction({
                transaction: signedTransaction
            });
            
            const txHash = response.hash;
            
            logger.info('Aptos transaction submitted successfully', 'AptosWalletService.submitTransaction', {
                txHash
            });
            
            return txHash;
        } catch (error) {
            logger.error('Failed to submit Aptos transaction', 'AptosWalletService.submitTransaction', error);
            throw new Error('Failed to submit transaction');
        }
    }

    /**
     * Get transaction history
     * @param address - Address to get history for
     * @param limit - Number of transactions to fetch
     * @returns Array of transactions
     */
    async getTransactionHistory(address: string, limit: number = 50): Promise<Transaction[]> {
        try {
            logger.debug('Getting Aptos transaction history', 'AptosWalletService.getTransactionHistory', {
                address,
                limit
            });
            
            const transactions = await this.aptos.getAccountTransactions({
                accountAddress: address,
                options: {
                    limit
                }
            });
            
            const formattedTransactions: Transaction[] = transactions.map((tx: any) => ({
                id: tx.hash,
                from: tx.sender,
                to: tx.payload?.arguments?.[0] || '',
                amount: tx.payload?.arguments?.[1] || '0',
                fee: tx.gas_used || '0',
                status: tx.success ? 'confirmed' : 'failed',
                timestamp: new Date(parseInt(tx.timestamp) / 1000),
                metadata: {
                    gasPrice: tx.gas_unit_price,
                    gasUsed: tx.gas_used,
                    version: tx.version
                }
            }));
            
            logger.info('Aptos transaction history retrieved', 'AptosWalletService.getTransactionHistory', {
                count: formattedTransactions.length
            });
            
            return formattedTransactions;
        } catch (error) {
            logger.error('Failed to get Aptos transaction history', 'AptosWalletService.getTransactionHistory', error);
            return [];
        }
    }

    /**
     * Validate Aptos address
     * @param address - Address to validate
     * @returns Validation result
     */
    static validateAddress(address: string): boolean {
        try {
            // Aptos addresses are 32 bytes (64 hex characters) with 0x prefix
            if (!address.startsWith('0x')) {
                return false;
            }
            
            const hexPart = address.slice(2);
            if (hexPart.length !== 64) {
                return false;
            }
            
            // Check if it's valid hex
            return /^[0-9a-fA-F]+$/.test(hexPart);
        } catch (error) {
            return false;
        }
    }

    /**
     * Get current network
     * @returns Network information
     */
    getCurrentNetwork(): { name: string; rpcUrl: string; chainId: number } {
        return AptosWalletService.NETWORKS[this.networkType];
    }

    /**
     * Get all accounts
     * @returns Array of wallet accounts
     */
    getAllAccounts(): WalletAccount[] {
        const accounts: WalletAccount[] = [];
        
        for (const [index, account] of this.accounts.entries()) {
            accounts.push({
                index,
                name: `Account ${index}`,
                address: account.accountAddress.toString(),
                publicKey: account.publicKey.toString(),
                balance: '0' // Will be updated when queried
            });
        }
        
        return accounts;
    }

    /**
     * Switch network
     * @param networkType - Network to switch to
     */
    async switchNetwork(networkType: 'mainnet' | 'testnet' | 'devnet'): Promise<void> {
        try {
            logger.info('Switching Aptos network', 'AptosWalletService.switchNetwork', {
                from: this.networkType,
                to: networkType
            });
            
            this.networkType = networkType;
            const networkConfig = AptosWalletService.NETWORKS[networkType];
            
            const config = new AptosConfig({
                network: networkType as Network,
                fullnode: networkConfig.rpcUrl
            });
            
            this.aptos = new Aptos(config);
            
            logger.info('Aptos network switched successfully', 'AptosWalletService.switchNetwork');
        } catch (error) {
            logger.error('Failed to switch Aptos network', 'AptosWalletService.switchNetwork', error);
            throw new Error('Failed to switch network');
        }
    }

    /**
     * Cleanup sensitive data
     */
    cleanup(): void {
        try {
            // Clear accounts from memory
            for (const account of this.accounts.values()) {
                MemoryUtils.secureCleanup(account);
            }
            this.accounts.clear();
            
            logger.info('AptosWalletService cleaned up', 'AptosWalletService.cleanup');
        } catch (error) {
            logger.error('Failed to cleanup AptosWalletService', 'AptosWalletService.cleanup', error);
        }
    }
}

export default AptosWalletService;
