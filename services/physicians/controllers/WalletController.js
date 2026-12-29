import Payout from '../../shared/models/Payout.js';

class WalletController {
  // Get wallet balance
  static async getWalletBalance(req, res) {
    try {
      const { id: user_id } = req.user;

      const balance = await Payout.getPhysicianBalance(user_id);

      res.status(200).json({
        success: true,
        data: balance,
      });
    } catch (error) {
      console.error('Error getting wallet balance:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to get wallet balance',
        error: error.message,
      });
    }
  }

  // Get transaction history
  static async getTransactionHistory(req, res) {
    try {
      const { id: user_id } = req.user;
      const { limit = 50, offset = 0, transaction_type, from_date, to_date } = req.query;

      const filters = {
        limit: parseInt(limit),
        offset: parseInt(offset),
      };
      if (transaction_type) filters.transaction_type = transaction_type;
      if (from_date) filters.from_date = from_date;
      if (to_date) filters.to_date = to_date;

      const transactions = await Payout.getTransactionHistory(user_id, filters);

      res.status(200).json({
        success: true,
        data: transactions,
      });
    } catch (error) {
      console.error('Error getting transaction history:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to get transaction history',
        error: error.message,
      });
    }
  }

  // Credit wallet (internal use - not exposed via API directly)
  static async creditWallet(physicianId, amount, description, referenceId) {
    return await Payout.createManualTransaction({
      physician_id: physicianId,
      amount: amount,
      transaction_type: 'credit',
      description: description,
      reference_id: referenceId,
    });
  }

  // Debit wallet (internal use - not exposed via API directly)
  static async debitWallet(physicianId, amount, description, referenceId) {
    return await Payout.createManualTransaction({
      physician_id: physicianId,
      amount: amount,
      transaction_type: 'debit',
      description: description,
      reference_id: referenceId,
    });
  }
}

export default WalletController;
