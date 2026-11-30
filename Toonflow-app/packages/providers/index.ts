/// <reference path="./types.d.ts" />

export type Provider = ProviderDefinition;
type ProviderAudioRequest = AudioRequest;
type ProviderImageRequest = ImageRequest;
type ProviderMediaAsset = MediaAsset;
type ProviderVideoRequest = VideoRequest;
export type {
  ProviderAudioRequest as AudioRequest,
  ProviderImageRequest as ImageRequest,
  ProviderMediaAsset as MediaAsset,
  ProviderVideoRequest as VideoRequest,
};
export type ProviderPrice = NonNullable<Awaited<ReturnType<NonNullable<Provider["getPrice"]>>>>;
export type ProviderPriceRequest = Parameters<NonNullable<Provider["getPrice"]>>[0];
export type ProviderPriceReference = NonNullable<ProviderPriceRequest["images"]>[number];
export type ProviderBalance = Awaited<ReturnType<NonNullable<Provider["getBalance"]>>>;
export type ProviderTools = ProviderContext["tool"];
export type ProviderTaskData = Parameters<NonNullable<ProviderContext["saveTaskData"]>>[0];
export type AudioConvertOptions = Parameters<ProviderTools["audio"]["convert"]>[1];
export type { FfmpegFactory, FfmpegCommand } from "@toonflow/ffmpeg/types";
