# Urban expansion in southeast Texas

This repository contains the Google Earth Engine scripts and input data used in the study:

**Urban expansion in southeast Texas: Quantifying land use change and identifying impacted soils**

Authors: Maliha Momtaj, Briana M. Wyatt, Hossein Talebi Khiavi, and Felipe Aburto.

## Study objective

This study quantified annual land-use transitions to developed land across eight counties in southeast Texas from 1985 to 2024. It also identified historically sampled National Cooperative Soil Survey pedons that were developed after sampling and evaluated the soil-taxonomic distribution of land converted to developed use.

## Study area

The analysis included the following Texas counties:

* Harris
* Fort Bend
* Montgomery
* Liberty
* Chambers
* Galveston
* Brazoria
* Waller

## Study period

1985-2024.

## Public Google Earth Engine datasets

* U.S. Forest Service Landscape Change Monitoring System:
  'USFS/GTAC/LCMS/v2024-10'

* OpenLandMap USDA Soil Taxonomy Great Groups:
  'OpenLandMap/SOL/SOL_GRTGROUP_USDA-SOILTAX_C/v01'

* FAO GAUL Level 2 administrative boundaries:
  'FAO/GAUL_SIMPLIFIED_500m/2015/level2'

## Additional soil datasets

### NCSS pedon data

Historical pedon locations and sampling years were obtained from the USDA Natural Resources Conservation Service National Cooperative Soil Survey Soil Characterization Database.

### gSSURGO map-unit data

Soil map-unit information was obtained from the USDA-NRCS Gridded Soil Survey Geographic Database. The analysis used the `MUPOLYGON` vector feature class and the retained map-unit attributes included:

* 'AREASYMBOL'
* 'MUKEY'
* 'MUSYM'
* 'MUNAME'
* 'TAXORDER'

## Repository structure

Urban-expansion-southeast-texas/
 README.md
 GEE/
     01_USFS_NCSS_pedon_transition_with_gSSURGO_soil_attributes.js
     02_LCMS_annual_transition.js
     03_USFS_LCMS_Annual_transition_by_county_1985-2024.js
     04_USDA_LCMS_soil_order_and_Great_Groups_transition_to_developed_analysis.js
 Data/
     mukey_musym_soil_order.zip
     NCSS_pedon_with_sampling_year_pb.zip
     OpenLandMap_GreatGroup_Lookup.csv


## Google Earth Engine scripts

### Script 01

Identifies NCSS pedon locations and nearby pixels that transitioned to developed land after the original sampling year and assigns gSSURGO map-unit attributes.

### Script 02

Calculates annual transitions from agriculture, forest, rangeland or pasture, and other land uses to developed land from 1985 to 2024.

### Script 03

Summarizes annual land-use transitions to developed land separately for the eight study-area counties.

### Script 04

Calculates total mapped soil area and cumulative developed-transition area by USDA Soil Order and Great Group. It also calculates availability share, development share, percentage-point difference, and representation ratio.

## Running the scripts

1. Sign in to the Google Earth Engine Code Editor.
2. Download the required files from the 'Data' folder.
3. Upload the NCSS pedon shapefile, gSSURGO 'MUPOLYGON' shapefile, and Great Group lookup CSV as Earth Engine assets.
4. Open the required JavaScript file from the 'GEE' folder.
5. Copy the script into the Earth Engine Code Editor.
6. Replace the asset IDs with the corresponding asset IDs from the user's Earth Engine project.
7. Click **Run**.
8. To identify NCSS pedon that have transition to developed after initial sampling in a year, move the year slider.
9. Open the **Tasks** tab and run the required export tasks.

## Reproducibility note

For cumulative soil-taxonomic summaries, each 30-m LCMS pixel was counted once if it transitioned to developed land during at least one annual interval from 1985-1986 through 2023-2024.

The OpenLandMap Great Group raster has an approximate spatial resolution of 250 m. Each 30-m LCMS pixel was assigned the Great Group class of the overlapping OpenLandMap cell.

## Software

* Google Earth Engine JavaScript API

## Data availability

The repository includes the Google Earth Engine scripts and input files required to reproduce the analyses. External datasets remain subject to the terms and conditions of their original providers.
