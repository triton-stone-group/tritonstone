// Only explicit assignment/stock labels count; arbitrary free-text notes do not.
const clean=value=>String(value??'').trim().toLowerCase().replace(/[_–—-]+/g,' ').replace(/\s+/g,' ');
const missing=value=>/^(?:|n\/?a|none|null|unknown|not available|not enrolled on vmw|-)$/i.test(String(value??'').trim());
const deny=/\b(?:reserved|reservation|in transit|under repair|repair|retired|removed from circulation|disposed|lost|stolen|recycl\w*|damaged|unavailable|decommission\w*|in service|in use|assigned|deployed|pending verification|quarantined|awaiting repair)\b/i;
export function stockAssignment(value){
 const label=clean(value);
 if(!label||deny.test(label))return false;
 return /^(?:(?:branch|warehouse|office|stockroom) (?:stock|inventory)|(?:open|available|unassigned|spare)(?: (?:device|equipment|asset))?(?: (?:staying|remaining|held|located))?(?: (?:at|in|with) (?:the )?(?:branch|warehouse|office|stockroom|location))?|(?:in stock|in inventory|stock)(?: (?:at|in) (?:the )?(?:branch|warehouse|office|stockroom|location))?)$/.test(label);
}
export function isUnassignedStock(value){
 return missing(value)||stockAssignment(value);
}
export function availableInventory(record,status){
 if(!record||!isUnassignedStock(record.person)||deny.test(String(status??'')))return false;
 // A stock label with no recorded location is still shown in the unclassified
 // group; an entirely blank assignment/location is not assumed available.
 return !missing(record.location)||stockAssignment(record.person)||stockAssignment(status);
}
