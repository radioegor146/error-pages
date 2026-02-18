import 'dotenv/config'
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { Cloudflare } from 'cloudflare'
import fs, { promises as fsPromises } from 'node:fs'
import path from 'node:path'
import z from 'zod'

import { getLogger } from './logger'

const environmentType = z.object({
  CLOUDFLARE_ACCOUNT_ID: z.string(),
  CLOUDFLARE_API_TOKEN: z.string(),

  S3_ACCESS_KEY: z.string(),
  S3_BUCKET: z.string(),
  S3_ENDPOINT: z.string(),
  S3_PUBLIC_ENDPOINT: z.string(),
  S3_REGION: z.string().default('auto'),
  S3_SECRET_KEY: z.string()
})

const distributionDirectory = 'dist'

const environment = environmentType.parse(process.env)

const logger = getLogger()

enum ErrorPageType {
  _500_ERRORS = '500_errors',
  _1000_ERRORS = '1000_errors',
  COUNTRY_CHALLENGE = 'country_challenge',
  IP_BLOCK = 'ip_block',
  MANAGED_CHALLENGE = 'managed_challenge',
  RATELIMIT_BLOCK = 'ratelimit_block',
  WAF_BLOCK = 'waf_block'
}

const pages = Object.values(ErrorPageType)

const client = new Cloudflare({
  apiToken: environment.CLOUDFLARE_API_TOKEN
})

const s3 = new S3Client({
  credentials: {
    accessKeyId: environment.S3_ACCESS_KEY,
    secretAccessKey: environment.S3_SECRET_KEY
  },
  endpoint: environment.S3_ENDPOINT,
  forcePathStyle: true,
  region: environment.S3_REGION
});

(async () => {
  try {
    const stat = await fsPromises.lstat(distributionDirectory)
    if (!stat.isDirectory()) {
      logger.fatal('dist is not a directory, wut?')
      return
    }
  } catch {
    logger.fatal('no dist directory exists, have you built pages?')
    return
  }

  const distributionEntries = await fsPromises.readdir(distributionDirectory, {
    recursive: true
  })

  const distributionFiles = distributionEntries.filter(file => {
    const stat = fs.statSync(path.join(distributionDirectory, file))
    return stat.isFile() && !stat.isDirectory()
  })

  const pagesToUpdate: ErrorPageType[] = []

  logger.info('uploading files to r2...')
  for (const file of distributionFiles) {
    const foundPage = pages.find(page => file === `${page}.html`)
    if (foundPage) {
      logger.info(`found page ${file}, will be updated`)
      pagesToUpdate.push(foundPage)
    }
    if (!foundPage && file.endsWith('.html')) {
      logger.warn(`found unused html file: ${file}, skipping`)
      continue
    }
    const command = new PutObjectCommand({
      Body: fs.createReadStream(path.join(distributionDirectory, file)),
      Bucket: environment.S3_BUCKET,
      Key: file.replaceAll('\\', '/')
    })
    await s3.send(command)
    logger.info(`uploaded ${file}`)
  }

  logger.info('updating pages on cloudflare')

  for (const page of pagesToUpdate) {
    await client.customPages.update(page, {
      account_id: environment.CLOUDFLARE_ACCOUNT_ID,
      state: 'customized',
      url: `${environment.S3_PUBLIC_ENDPOINT}/${page}.html`,
    })
    logger.info(`updated ${page}`)
  }

  logger.info('done')
// eslint-disable-next-line unicorn/prefer-top-level-await
})().catch(error => logger.error(error))
