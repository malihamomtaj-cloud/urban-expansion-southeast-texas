// LCMS annual land-use transitions to Developed land
// Study period: 1985-2024
// Study area:
// Harris, Fort Bend, Montgomery, Liberty, Chambers,
// Galveston, Brazoria, and Waller counties, Texas
// Dataset: USFS Landscape Change Monitoring System v2024-10
// Annual transitions are calculated independently for each year pair.
// Areas are calculated using the native 30 m LCMS equal-area projection.
// Results are exported as CSV files.

// 1. Analysis settings
var firstYear = 1985;
var lastYear = 2024;
var analysisScale = 30;
var batchSize = 5;
var pixelAreaKm2 = 0.0009;

// 2. Study area
var countyNames = [
  'Harris',
  'Fort Bend',
  'Montgomery',
  'Liberty',
  'Chambers',
  'Galveston',
  'Brazoria',
  'Waller'
];

var administrativeBoundaries = ee.FeatureCollection(
  'FAO/GAUL_SIMPLIFIED_500m/2015/level2'
);

var studyCounties = administrativeBoundaries
  .filter(ee.Filter.eq('ADM1_NAME', 'Texas'))
  .filter(ee.Filter.inList('ADM2_NAME', countyNames));

var studyArea = studyCounties.geometry();

// 3. Import LCMS dataset
var lcmsCollection = ee.ImageCollection(
  'USFS/GTAC/LCMS/v2024-10'
)
  .filterDate(
    firstYear + '-01-01',
    (lastYear + 1) + '-01-01'
  )
  .filterBounds(studyArea);

// 4. Get the LCMS Land Use image for one year
function getLandUseImage(year) {

  year = ee.Number(year).toInt();

  var startDate = ee.Date.fromYMD(year, 1, 1);
  var endDate = startDate.advance(1, 'year');

  return ee.Image(
    lcmsCollection.filterDate(startDate, endDate).first()
  )
    .select('Land_Use')
    .clip(studyArea);
}

// Native LCMS projection
var lcmsProjection = getLandUseImage(firstYear)
  .projection();

// 5. Create a transition image for one year pair
// LCMS Land Use values:
// 1 = Agriculture
// 2 = Developed
// 3 = Forest
// 4 = Other
// 5 = Rangeland or Pasture
//
// Transition image values:
// 1 = Agriculture to Developed
// 2 = Forest to Developed
// 3 = Rangeland or Pasture to Developed
// 4 = Other to Developed
// 0 = No selected transition

function createTransitionImage(startYear) {

  startYear = ee.Number(startYear).toInt();

  var currentLandUse = getLandUseImage(startYear);
  var nextLandUse = getLandUseImage(startYear.add(1));

  var transitionImage = currentLandUse
    .multiply(0)
    .toByte()

    .where(
      currentLandUse.eq(1).and(nextLandUse.eq(2)),
      1
    )

    .where(
      currentLandUse.eq(3).and(nextLandUse.eq(2)),
      2
    )

    .where(
      currentLandUse.eq(5).and(nextLandUse.eq(2)),
      3
    )

    .where(
      currentLandUse.eq(4).and(nextLandUse.eq(2)),
      4
    )

    .rename('transition')
    .clip(studyArea);

  return transitionImage;
}

// 6. Calculate statistics for one year pair
function createAnnualSummary(startYear) {

  startYear = ee.Number(startYear).toInt();

  // Retain only pixels that transitioned to Developed.
  var transitionImage = createTransitionImage(startYear)
    .selfMask();

  // Calculate pixel area in square kilometers.
  var areaImage = ee.Image.pixelArea()
    .divide(1000000)
    .rename('area_km2')
    .updateMask(transitionImage.mask());

  // Sum pixel areas by transition category.
  var stats = areaImage
    .addBands(transitionImage)
    .reduceRegion({
      reducer: ee.Reducer.sum().group({
        groupField: 1,
        groupName: 'transition'
      }),
      geometry: studyArea,
      crs: lcmsProjection,
      scale: analysisScale,
      maxPixels: 1e13,
      tileScale: 4
    });

  var groups = ee.List(
    stats.get('groups', ee.List([]))
  );

  // Assign zero area to transition categories that are absent.
  var transitionAreas = ee.Dictionary(
    groups.iterate(function(item, result) {

      item = ee.Dictionary(item);

      var transitionCode = ee.Number(
        item.get('transition')
      ).format('%d');

      return ee.Dictionary(result)
        .set(transitionCode, item.get('sum'));

    }, ee.Dictionary({
      '1': 0,
      '2': 0,
      '3': 0,
      '4': 0
    }))
  );

  var agricultureArea = ee.Number(transitionAreas.get('1'));
  var forestArea = ee.Number(transitionAreas.get('2'));
  var rangelandArea = ee.Number(transitionAreas.get('3'));
  var otherArea = ee.Number(transitionAreas.get('4'));

  var totalTransitionArea = agricultureArea
    .add(forestArea)
    .add(rangelandArea)
    .add(otherArea);

  // Area-equivalent pixel counts account for partial boundary pixels.
  var agriculturePixels = agricultureArea.divide(pixelAreaKm2);
  var forestPixels = forestArea.divide(pixelAreaKm2);
  var rangelandPixels = rangelandArea.divide(pixelAreaKm2);
  var otherPixels = otherArea.divide(pixelAreaKm2);

  var totalTransitionPixels = totalTransitionArea
    .divide(pixelAreaKm2);

  return ee.Feature(null, {

    start_year: startYear,
    end_year: startYear.add(1),

    year_pair: startYear
      .format('%d')
      .cat('-')
      .cat(startYear.add(1).format('%d')),

    agriculture_to_developed_pixels: agriculturePixels,
    forest_to_developed_pixels: forestPixels,
    rangeland_or_pasture_to_developed_pixels: rangelandPixels,
    other_to_developed_pixels: otherPixels,
    total_transition_pixels: totalTransitionPixels,

    agriculture_to_developed_km2: agricultureArea,
    forest_to_developed_km2: forestArea,
    rangeland_or_pasture_to_developed_km2: rangelandArea,
    other_to_developed_km2: otherArea,
    total_transition_km2: totalTransitionArea
  });
}

// 7. Create and export annual transition tables
// Results are exported in five-year batches to reduce
// computational demand. Each row represents one annual interval.

for (var start = firstYear;
     start < lastYear;
     start += batchSize) {

  var end = Math.min(
    start + batchSize - 1,
    lastYear - 1
  );

  var transitionStartYears = ee.List.sequence(
    start,
    end
  );

  var annualTransitionTable = ee.FeatureCollection(
    transitionStartYears.map(createAnnualSummary)
  );

  var exportName =
    'USFS_LCMS_Annual_Transitions_to_Developed_' +
    start + '_' + (end + 1);

  Export.table.toDrive({

    collection: annualTransitionTable,

    description: exportName,

    fileNamePrefix: exportName,

    fileFormat: 'CSV',

    selectors: [
      'start_year',
      'end_year',
      'year_pair',

      'agriculture_to_developed_pixels',
      'forest_to_developed_pixels',
      'rangeland_or_pasture_to_developed_pixels',
      'other_to_developed_pixels',
      'total_transition_pixels',

      'agriculture_to_developed_km2',
      'forest_to_developed_km2',
      'rangeland_or_pasture_to_developed_km2',
      'other_to_developed_km2',
      'total_transition_km2'
    ]
  });
}
