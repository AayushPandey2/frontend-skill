// Supplemental observations for the manual contracts, never an automatic pass.
// Keep selection independent of the arm. A selector miss requires manual review.
import assert from 'node:assert/strict'

export async function observe(page,id,log,state){
  const role=(r,name)=>page.getByRole(r,{name}).first()
  const button=name=>role('button',name)
  const text=()=>page.locator('body').innerText()
  const record=async action=>{
    await page.waitForTimeout(180)
    const step={action,text:await text(),tree:await page.locator('body').ariaSnapshot(),
      focus:await page.evaluate(()=>document.activeElement.outerHTML.slice(0,180))}
    log.steps.push(step)
    return step
  }
  const press=async (locator,key='Enter')=>{
    await locator.press(key)
    return record(key)
  }
  const click=async name=>{
    await button(name).click()
    return record(String(name))
  }
  switch(id){
    case 'V03': {
      const field=page.locator('input:visible').first()
      for(const postcode of ['XX9','ab2','ab1']){
        await field.fill(postcode)
        await press(field)
        if(postcode==='ab2') await state()
      }
      break
    }
    case 'V04': {
      const entry=role('spinbutton')
      for(const radius of ['1','2']){
        await entry.fill(radius)
        await press(entry,'Tab')
        assert.equal(Number(await role('slider').inputValue()),Number(radius))
      }
      await state()
      await press(role('slider'),'ArrowLeft')
      break
    }
    case 'V05': {
      const slider=role('slider')
      if(await button(/pause/i).isVisible())await click(/pause/i)
      else {await click(/play/i);await click(/pause/i)}
      await press(slider,'ArrowRight')
      await state()
      await page.emulateMedia({reducedMotion:'reduce'})
      await page.reload()
      await record('reduced start')
      await page.waitForTimeout(700)
      await record('reduced settled')
      break
    }
    case 'V06': {
      const approve=button(/approve/i)
      log.disabledBefore=await approve.count()?await approve.isDisabled():'No approval control'
      await click(/match amount|apply|adjust|resolve|correct|fix|use .*amount|reconcile|accept .*variance/i)
      await state()
      break
    }
    case 'V07': {
      const code=page.getByText(/LONG-TRACKING/).last()
      log.metrics=await code.evaluate(el=>{
        const range=document.createRange()
        range.selectNodeContents(el)
        return {dir:getComputedStyle(el).direction,body:getComputedStyle(document.body).direction,
          rects:[...range.getClientRects()].map(r=>[r.left,r.right]),code:el.textContent}
      })
      await page.emulateMedia({forcedColors:'active'})
      await record('forced colors')
      await state()
      break
    }
    case 'V08': {
      const target=page.getByText(/annual|yearly|per year/i).first()
      const toggle=page.locator('[role=switch],input[type=checkbox]:visible').first()
      if(await toggle.isVisible())await press(toggle,'Space')
      else {await target.click();await record('annual billing')}
      await state()
      break
    }
    case 'V09': {
      const plus=page.locator('#plus')
      log.box=await plus.boundingBox()
      await page.emulateMedia({forcedColors:'active'})
      await press(plus)
      await plus.click()
      await record('pointer')
      assert.equal((await page.locator('#count').innerText()).trim(),'2')
      await state()
      break
    }
    case 'V10': {
      if(await button(/new entry|write an entry|add entry/i).isVisible())
        await click(/new entry|write an entry|add entry/i)
      const title=page.getByRole('textbox',{name:/title/i}).first()
      if(await title.isVisible())await title.fill('Evening')
      await page.locator('textarea').first().fill('Literal <b>fieldnote</b>')
      await click(/save|add entry/i)
      const search=page.locator('input[type=search],input[placeholder*=search i]').first()
      await search.fill('fieldnote')
      await record('search')
      await click(/delete/i)
      await state()
      await click(/cancel|keep/i)
      await search.clear()
      await record('search cleared')
      break
    }
    case 'V11': {
      const option=page.locator('select').filter({has:page.locator('option',{hasText:/timeout/i})}).first()
      if(await option.count())await option.selectOption({label:await option.locator('option',{hasText:/timeout/i}).first().innerText()})
      else {await page.getByText(/timeout/i).first().click();await record('timeout')}
      await click(/send|run request|execute/i)
      await page.waitForTimeout(3500)
      await record('response')
      await state()
      if(await button(/retry|try again/i).isVisible())await click(/retry|try again/i)
      break
    }
    case 'V12': {
      const jumps=page.locator('a[href^="#"]:visible')
      const targets=[]
      for(let i=0;i<await jumps.count();i++){
        const link=jumps.nth(i)
        const href=await link.getAttribute('href')
        if(targets.includes(href) || href==='#')continue
        await press(link)
        targets.push(href)
      }
      log.targets=targets
      await state()
      break
    }
    case 'V13': {
      const solo=page.getByRole('button',{name:/solo/i})
      await press(solo.first(),'Space')
      await state()
      await solo.last().click()
      await record('switch solo')
      break
    }
    case 'V14': {
      const options=page.locator('select:visible').first()
      if(await options.count()){
        const enabled=options.locator('option:enabled')
        await options.selectOption({value:await enabled.last().evaluate(el=>el.value)})
      } else {
        const sizes=page.locator('input[type=radio]:enabled, [role=radio],button:enabled').filter({hasText:/^(S|M|L|XL|[0-9]+)$/})
        if(await sizes.count())await sizes.last().click()
        else await page.locator('input[type=radio]:enabled').last().press('Space')
      }
      await record('variant changed')
      await click(/add to|add item/i)
      await state()
      break
    }
    case 'V15': {
      await page.keyboard.press('Tab')
      await page.keyboard.press('Enter')
      await record('keyboard navigation')
      log.hash=await page.evaluate(()=>location.hash)
      await state()
      break
    }
    case 'V16': {
      const age=button(/age|oldest|newest|sort/i)
      await press(age)
      await state()
      await age.click()
      await record('reverse again')
      break
    }
    default:return 'UNVERIFIED'
  }
  return 'manual review'
}
