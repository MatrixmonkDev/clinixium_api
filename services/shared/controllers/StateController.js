import State from '../models/State.js';

class StateController {
  static async listStates(req, res, next) {
    try {
      const states = await State.findAll();

      res.status(200).json({
        success: true,
        data: states,
      });
    } catch (error) {
      next(error);
    }
  }

  static async getStateById(req, res, next) {
    try {
      const { id } = req.params;
      const state = await State.findById(id);

      if (!state) {
        return res.status(404).json({
          success: false,
          message: 'State not found',
        });
      }

      res.status(200).json({
        success: true,
        data: state,
      });
    } catch (error) {
      next(error);
    }
  }
}

export default StateController;
