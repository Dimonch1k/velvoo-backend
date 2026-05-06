export interface S3UploadResult {
	url: string
	key: string
	etag: string
}

export interface S3DeleteResult {
	success: boolean
	key: string
}

export interface S3Config {
	accessKeyId: string
	secretAccessKey: string
	region: string
	bucket: string
}
