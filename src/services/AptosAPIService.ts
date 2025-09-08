/**
 * AptosAPIService - Service for interacting with Aptos blockchain API
 * 
 * This service provides the same interface as CardanoAPIService
 * but uses Aptos REST API instead.
 */

import { Aptos, AptosConfig, Network } from '@aptos-labs/ts-sdk';
import logger from '../utils/Logger';
import { environment } from '../config/Environment';

export interface AptosNetworkInfo {
    name: string;
    rpcUrl: string;
    chainId: number;
    blockHeight: number;
    epoch: number;
}

export interface AptosTransactionInfo {
    hash: string;
    sender: string;
    recipient?: string;
    amount: string;
    gasUsed: string;
    gasPrice: string;
    timestamp: string;
    success: boolean;
    version: number;
}

export class AptosAPIService {
    private static instance: AptosAPIService;
    private aptos: Aptos;
    private networkType: 'mainnet' | 'testnet' | 'devnet';
    private apiKey?: string;

    // Network configurations
    private static readonly NETWORKS = {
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

    public static getInstance(): AptosAPIService {
        if (!AptosAPIService.instance) {
            AptosAPIService.instance = new AptosAPIService();
        }
        return AptosAPIService.instance;
    }

    private constructor() {
        this.networkType = 'testnet'; // Default to testnet
        this.apiKey = environment.get('APTOS_API_KEY');
        this.initializeAptos();
    }

    private initializeAptos(): void {
        const networkConfig = AptosAPIService.NETWORKS[this.networkType];
        
        const config = new AptosConfig({
            network: this.networkType as Network,
            fullnode: networkConfig.rpcUrl,
            ...(this.apiKey && { fullnode: `${networkConfig.rpcUrl}?api_key=${this.apiKey}` })
        });
        
        this.aptos = new Aptos(config);
        
        logger.info('AptosAPIService initialized', 'AptosAPIService.constructor', {
            network: this.networkType,
            rpcUrl: networkConfig.rpcUrl
        });
    }

    /**
     * Set network type
     * @param networkType - Network to use
     */
    setNetwork(networkType: 'mainnet' | 'testnet' | 'devnet'): void {
        if (this.networkType !== networkType) {
            this.networkType = networkType;
            this.initializeAptos();
            logger.info('Aptos network switched', 'AptosAPIService.setNetwork', { networkType });
        }
    }

    /**
     * Get current network
     * @returns Network information
     */
    getNetwork(): AptosNetworkInfo {
        const networkConfig = AptosAPIService.NETWORKS[this.networkType];
        return {
            name: networkConfig.name,
            rpcUrl: networkConfig.rpcUrl,
            chainId: networkConfig.chainId,
            blockHeight: 0, // Will be updated when queried
            epoch: 0 // Will be updated when queried
        };
    }

    /**
     * Get latest block information
     * @returns Latest block info
     */
    async getLatestBlock(): Promise<{
        time: number;
        height: number;
        hash: string;
        epoch: number;
        size: number;
        tx_count: number;
        confirmations: number;
    }> {
        try {
            const ledgerInfo = await this.aptos.getLedgerInfo();
            
            return {
                time: Math.floor(Date.now() / 1000),
                height: parseInt(ledgerInfo.block_height),
                hash: ledgerInfo.block_hash,
                epoch: parseInt(ledgerInfo.epoch),
                size: 0, // Not available in Aptos
                tx_count: 0, // Not available in Aptos
                confirmations: 1
            };
        } catch (error) {
            logger.error('Failed to get latest block', 'AptosAPIService.getLatestBlock', error);
            throw new Error('Failed to get latest block');
        }
    }

    /**
     * Validate Aptos address
     * @param address - Address to validate
     * @returns Validation result
     */
    async validateAddress(address: string): Promise<{
        address: string;
        is_valid: boolean;
        type?: string;
    }> {
        try {
            // Basic format validation
            if (!address.startsWith('0x')) {
                return {
                    address,
                    is_valid: false,
                    type: 'invalid_format'
                };
            }

            const hexPart = address.slice(2);
            if (hexPart.length !== 64) {
                return {
                    address,
                    is_valid: false,
                    type: 'invalid_length'
                };
            }

            // Check if it's valid hex
            if (!/^[0-9a-fA-F]+$/.test(hexPart)) {
                return {
                    address,
                    is_valid: false,
                    type: 'invalid_hex'
                };
            }

            // Try to get account info to verify it exists
            try {
                await this.aptos.getAccountInfo({
                    accountAddress: address
                });
                
                return {
                    address,
                    is_valid: true,
                    type: 'account'
                };
            } catch (error) {
                // Address format is valid but account might not exist
                return {
                    address,
                    is_valid: true,
                    type: 'valid_format'
                };
            }
        } catch (error) {
            logger.error('Failed to validate address', 'AptosAPIService.validateAddress', error);
            return {
                address,
                is_valid: false,
                type: 'validation_error'
            };
        }
    }

    /**
     * Convert APT to octas
     * @param apt - Amount in APT
     * @returns Amount in octas
     */
    static aptToOctas(apt: string | number): string {
        const aptNum = typeof apt === 'string' ? parseFloat(apt) : apt;
        return Math.floor(aptNum * 100000000).toString(); // 1 APT = 10^8 octas
    }

    /**
     * Convert octas to APT
     * @param octas - Amount in octas
     * @returns Amount in APT
     */
    static octasToApt(octas: string | number): string {
        const octasNum = typeof octas === 'string' ? parseInt(octas) : octas;
        return (octasNum / 100000000).toFixed(8); // 1 APT = 10^8 octas
    }

    /**
     * Format amount with proper units
     * @param amount - Amount in octas
     * @param showUnit - Whether to show unit
     * @returns Formatted amount string
     */
    static formatAmount(amount: string | number, showUnit: boolean = true): string {
        const apt = AptosAPIService.octasToApt(amount);
        const formatted = parseFloat(apt).toLocaleString('en-US', {
            minimumFractionDigits: 0,
            maximumFractionDigits: 8
        });
        return showUnit ? `${formatted} APT` : formatted;
    }

    /**
     * Get account balance
     * @param address - Account address
     * @returns Balance in octas
     */
    async getAccountBalance(address: string): Promise<string> {
        try {
            const resources = await this.aptos.getAccountResources({
                accountAddress: address
            });

            // Find APT coin resource
            const aptCoinResource = resources.find(
                (resource) => resource.type === '0x1::coin::CoinStore<0x1::aptos_coin::AptosCoin>'
            );

            if (!aptCoinResource) {
                return '0';
            }

            return (aptCoinResource.data as any).coin.value;
        } catch (error) {
            logger.error('Failed to get account balance', 'AptosAPIService.getAccountBalance', error);
            return '0';
        }
    }

    /**
     * Get account transactions
     * @param address - Account address
     * @param limit - Number of transactions to fetch
     * @returns Array of transactions
     */
    async getAccountTransactions(address: string, limit: number = 50): Promise<AptosTransactionInfo[]> {
        try {
            const transactions = await this.aptos.getAccountTransactions({
                accountAddress: address,
                options: {
                    limit
                }
            });

            return transactions.map((tx: any) => ({
                hash: tx.hash,
                sender: tx.sender,
                recipient: tx.payload?.arguments?.[0] || undefined,
                amount: tx.payload?.arguments?.[1] || '0',
                gasUsed: tx.gas_used || '0',
                gasPrice: tx.gas_unit_price || '0',
                timestamp: tx.timestamp,
                success: tx.success || false,
                version: tx.version
            }));
        } catch (error) {
            logger.error('Failed to get account transactions', 'AptosAPIService.getAccountTransactions', error);
            return [];
        }
    }

    /**
     * Get transaction by hash
     * @param txHash - Transaction hash
     * @returns Transaction information
     */
    async getTransaction(txHash: string): Promise<AptosTransactionInfo | null> {
        try {
            const tx = await this.aptos.getTransactionByHash({
                transactionHash: txHash
            });

            return {
                hash: tx.hash,
                sender: tx.sender,
                recipient: tx.payload?.arguments?.[0] || undefined,
                amount: tx.payload?.arguments?.[1] || '0',
                gasUsed: tx.gas_used || '0',
                gasPrice: tx.gas_unit_price || '0',
                timestamp: tx.timestamp,
                success: tx.success || false,
                version: tx.version
            };
        } catch (error) {
            logger.error('Failed to get transaction', 'AptosAPIService.getTransaction', error);
            return null;
        }
    }

    /**
     * Estimate transaction fee
     * @param fromAddress - Sender address
     * @param toAddress - Recipient address
     * @param amount - Amount in octas
     * @returns Estimated fee in octas
     */
    async estimateTransactionFee(
        fromAddress: string,
        toAddress: string,
        amount: string
    ): Promise<string> {
        try {
            // Aptos has a fixed gas price, so we can estimate based on transaction type
            // For simple transfer, it's typically around 100 gas units
            const gasPrice = 100; // Base gas price
            const gasUnits = 100; // Estimated gas units for transfer
            
            return (gasPrice * gasUnits).toString();
        } catch (error) {
            logger.error('Failed to estimate transaction fee', 'AptosAPIService.estimateTransactionFee', error);
            return '10000'; // Default fallback fee
        }
    }

    /**
     * Get network status
     * @returns Network status information
     */
    async getNetworkStatus(): Promise<{
        isOnline: boolean;
        blockHeight: number;
        epoch: number;
        chainId: number;
        networkName: string;
    }> {
        try {
            const ledgerInfo = await this.aptos.getLedgerInfo();
            
            return {
                isOnline: true,
                blockHeight: parseInt(ledgerInfo.block_height),
                epoch: parseInt(ledgerInfo.epoch),
                chainId: AptosAPIService.NETWORKS[this.networkType].chainId,
                networkName: this.networkType
            };
        } catch (error) {
            logger.error('Failed to get network status', 'AptosAPIService.getNetworkStatus', error);
            return {
                isOnline: false,
                blockHeight: 0,
                epoch: 0,
                chainId: 0,
                networkName: this.networkType
            };
        }
    }

    /**
     * Check if address is valid Aptos format
     * @param address - Address to check
     * @returns True if valid format
     */
    static isValidAddressFormat(address: string): boolean {
        try {
            if (!address.startsWith('0x')) {
                return false;
            }
            
            const hexPart = address.slice(2);
            if (hexPart.length !== 64) {
                return false;
            }
            
            return /^[0-9a-fA-F]+$/.test(hexPart);
        } catch (error) {
            return false;
        }
    }

    /**
     * Cleanup service
     */
    cleanup(): void {
        logger.info('AptosAPIService cleaned up', 'AptosAPIService.cleanup');
    }
}

export default AptosAPIService;
