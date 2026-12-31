import {test,expect} from '@playwright/test'
import {pathToFileURL} from 'node:url'
test('dashboard filter, archive, search, light mode and mobile layout',async({page})=>{
 await page.goto(pathToFileURL('ArtifactLens.html').href)
 await page.screenshot({path:'docs/preview.jpg',quality:88,fullPage:true})
 await page.click('.metric.Missing')
 await expect(page.locator('tbody tr:visible')).toHaveCount(1)
 await page.click('[data-filter="Archive"]')
 await expect(page.locator('tbody tr:visible')).toHaveCount(2)
 await page.fill('input','index.html')
 await expect(page.locator('tbody tr:visible')).toHaveCount(1)
 await page.click('#theme')
 await page.setViewportSize({width:375,height:812})
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
})
