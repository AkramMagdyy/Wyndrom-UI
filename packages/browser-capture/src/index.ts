import {
  ProductionPageCaptureSchema,
  type DomainError,
  type ProductionPageCapture,
  type ProductionPageCaptureRequest,
  createFoundationFixtureBundle,
  DomainError as CaptureDomainError,
  err,
  ok,
  type Result
} from "@wyndrom/shared-types";

export interface BrowserCaptureService {
  capture(
    request: ProductionPageCaptureRequest
  ): Promise<Result<ProductionPageCapture, DomainError>>;
}

export class FixtureBrowserCaptureService implements BrowserCaptureService {
  public async capture(
    request: ProductionPageCaptureRequest
  ): Promise<Result<ProductionPageCapture, DomainError>> {
    if (!request.targetUrl.includes("fleet.example.com")) {
      return err(
        new CaptureDomainError({
          code: "CAPTURE_ERROR",
          message: "Fixture capture service only supports the FleetOps demo URL."
        })
      );
    }

    const capture = createFoundationFixtureBundle().capture;
    return ok(ProductionPageCaptureSchema.parse(capture));
  }
}
