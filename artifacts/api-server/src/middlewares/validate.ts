import type { Request, Response, NextFunction } from "express";
import { ZodType } from "zod";

export const validate = (
  schemaOrObj: ZodType<any> | { body?: ZodType<any>; query?: ZodType<any>; params?: ZodType<any> }
) => {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (schemaOrObj instanceof ZodType) {
        req.body = await schemaOrObj.parseAsync(req.body);
      } else {
        if (schemaOrObj.body) {
          req.body = await schemaOrObj.body.parseAsync(req.body);
        }
        if (schemaOrObj.query) {
          req.query = await schemaOrObj.query.parseAsync(req.query) as any;
        }
        if (schemaOrObj.params) {
          req.params = await schemaOrObj.params.parseAsync(req.params) as any;
        }
      }
      next();
    } catch (error: any) {
      if (error.errors) {
        const errorMsg = error.errors
          .map((e: any) => `${e.path.join(".")}: ${e.message}`)
          .join(", ");
        res.status(400).json({ error: errorMsg });
      } else {
        res.status(400).json({ error: error.message || "Validation failed" });
      }
    }
  };
};
