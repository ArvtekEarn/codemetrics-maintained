import { RequestType } from "vscode-languageserver";
import { IMetricsModel } from "../../core/MetricsModel";
import { IVSCodeMetricsConfiguration } from "./VSCodeMetricsConfiguration";

export class RequestData {
    configuration: IVSCodeMetricsConfiguration;
    uri: string;
}

export const MetricsRequestType: RequestType<RequestData, IMetricsModel[], any> = new RequestType(
    "codemetrics/metrics"
);
